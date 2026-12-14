"""《长夜归途》试玩打分。

读取 run.py 产出的 runs.jsonl（或 runs/*.json），给每局和每章打分，写 report.md 与 summary.json。

    python tools/playtest/score.py playtest-report

分数含义（0–100，越高越接近设计目标）：
  完成  —— 过关 100；失败按撑到的天数折算；超时 40
  张力  —— 每夜「压力」落在 0.1–0.6 之间最好（有压力、没崩）；前两夜允许轻松
  节奏  —— 过关天数落在目标区间满分，每偏一天扣 10
  经济  —— 金币长期闲置、居民空等工具会扣分
  体验分 = 0.3 完成 + 0.3 张力 + 0.2 节奏 + 0.2 经济
难度判定看「胜率是否落在该策略的目标区间」，只守不建胜率高说明太简单。
所有目标值都在下面的常量里，按设计意图改即可。
"""
import json
import statistics
import sys
from collections import Counter, defaultdict
from pathlib import Path

# 每章目标过关天数（含端点）。第 2 章是撑到第 6 天，召龙章节第 40 夜终局。
CLEAR_DAYS = {1: (6, 10), 2: (6, 6), 3: (10, 18), 4: (14, 22), 5: (24, 40), 6: (24, 40), 7: (24, 40), 8: (24, 40),
              9: (24, 40), 10: (24, 40)}
# 各策略目标胜率区间
WIN_TARGET = {'balanced': (0.6, 0.9), 'turtle': (0.5, 0.95), 'rush': (0.3, 0.85), 'lazy': (0.0, 0.25)}
STRATEGY_NAMES = {'balanced': '均衡', 'turtle': '龟缩种田', 'rush': '速攻', 'lazy': '只守不建'}
PRESSURE_BAND = (0.1, 0.6)
WEIGHTS = {'completion': 0.3, 'tension': 0.3, 'pacing': 0.2, 'economy': 0.2}
MILESTONES = [('people10', '10 人'), ('people20', '20 人'), ('camp1', '营地 1 级'), ('camp2', '营地 2 级'),
              ('camp3', '营地 3 级'), ('camp4', '营地 4 级'), ('firstTower', '首座弓塔'), ('raid', '首次远征'),
              ('finalRaid', '主巢决战'), ('part:explore', '古符'), ('part:patron', '银行信物'), ('part:craft', '基座'),
              ('part:battle', '战利品')]


def clamp(x, lo=0.0, hi=100.0):
    return max(lo, min(hi, x))


def night_pressure(n):
    p = max(1 - n.get('campMinPct', 1), 0.5 if n.get('breaches') else 0.0,
            min(1.0, 2 * n.get('losses', 0) / max(1, n.get('people', 1))), 0.35 * min(1, n.get('kingDeaths', 0)))
    return round(min(1.0, p), 2)


def score_run(run):
    chapter, result, day = run.get('chapter', 1), run.get('result'), run.get('day', 1)
    lo, hi = CLEAR_DAYS.get(chapter, (10, 40))
    nights = run.get('nights') or []
    pressures = [night_pressure(n) for n in nights]
    # 完成
    if result == 'clear':
        completion = 100
    elif result == 'lost':
        completion = clamp(70 * (day - 1) / max(1, hi))
    elif result == 'timeout':
        completion = 40
    else:
        completion = 0
    # 张力：每夜打分
    marks = []
    for k, p in enumerate(pressures):
        lost_here = result == 'lost' and k == len(pressures) - 1
        if lost_here:
            marks.append(0)
        elif PRESSURE_BAND[0] <= p <= PRESSURE_BAND[1]:
            marks.append(1)
        elif p < PRESSURE_BAND[0]:
            marks.append(1 if k < 2 else 0.45)
        else:
            marks.append(0.35)
    tension = 100 * sum(marks) / len(marks) if marks else 50
    # 节奏
    if result == 'clear':
        miss = lo - day if day < lo else day - hi if day > hi else 0
        pacing = clamp(100 - 10 * miss)
    elif result == 'lost':
        pacing = clamp(30 * day / max(1, lo))
    else:
        pacing = 40
    # 经济
    seconds = max(1, run.get('seconds', 1))
    people = statistics.mean([s.get('people', 0) for s in run.get('samples') or [{'people': 1}]]) or 1
    hoard = run.get('hoardSeconds', 0) / seconds
    idle = run.get('idleResidentSeconds', 0) / (seconds * max(1, people))
    economy = clamp(100 - 120 * hoard - 150 * idle)
    total = sum(WEIGHTS[k] * v for k, v in
                {'completion': completion, 'tension': tension, 'pacing': pacing, 'economy': economy}.items())
    return {'completion': round(completion), 'tension': round(tension), 'pacing': round(pacing), 'economy': round(economy),
            'total': round(total), 'pressures': pressures, 'hoard': round(hoard, 2), 'idle': round(idle, 3)}


def median(values):
    values = [v for v in values if v is not None]
    return statistics.median(values) if values else None


def fmt(v, suffix=''):
    if v is None:
        return '—'
    if isinstance(v, float):
        v = round(v, 1)
        if v == int(v):
            v = int(v)
    return f'{v}{suffix}'


def report(runs, out=None):
    runs = [r for r in runs if r]
    for run in runs:
        run['score'] = score_run(run) if run.get('result') != 'crash' else None
    groups = defaultdict(list)
    for run in runs:
        groups[(run.get('chapter'), run.get('strategy'))].append(run)
    chapters = sorted({c for c, _ in groups})
    flags, rows, chapter_scores = [], [], {}

    for chapter in chapters:
        played = []
        for strategy in ['balanced', 'turtle', 'rush', 'lazy'] + sorted({s for c, s in groups if c == chapter} - set(WIN_TARGET)):
            group = [r for r in groups.get((chapter, strategy)) or [] if r.get('result') != 'crash']
            if not group:
                continue
            scored = [r for r in group if r['score']]
            wins = sum(r['result'] == 'clear' for r in group)
            rate = wins / len(group)
            lo, hi = WIN_TARGET.get(strategy, (0, 1))
            verdict = '偏难' if rate < lo else '偏易' if rate > hi else '合适'
            clear_days = [r['day'] for r in group if r['result'] == 'clear']
            fail_days = [r['day'] for r in group if r['result'] == 'lost']
            mean_total = statistics.mean([r['score']['total'] for r in scored]) if scored else 0
            rows.append({'chapter': chapter, 'strategy': strategy, 'runs': len(group), 'winRate': round(rate, 2),
                         'verdict': verdict, 'clearDay': median(clear_days), 'failDay': median(fail_days),
                         'score': round(mean_total), 'completion': round(statistics.mean([r['score']['completion'] for r in scored])) if scored else 0,
                         'tension': round(statistics.mean([r['score']['tension'] for r in scored])) if scored else 0,
                         'pacing': round(statistics.mean([r['score']['pacing'] for r in scored])) if scored else 0,
                         'economy': round(statistics.mean([r['score']['economy'] for r in scored])) if scored else 0})
            name = STRATEGY_NAMES.get(strategy, strategy)
            if verdict != '合适':
                flags.append((2 if strategy in ('balanced', 'lazy') else 1,
                              f'第 {chapter} 章「{name}」胜率 {round(rate * 100)}%（目标 {round(lo * 100)}–{round(hi * 100)}%）→ {verdict}'))
            if fail_days:
                common = Counter(fail_days).most_common(1)[0]
                if common[1] >= 2:
                    blood = '（血月）' if common[0] % 5 == 0 else ''
                    flags.append((2, f'第 {chapter} 章「{name}」{common[1]} 局都倒在第 {common[0]} 夜{blood}'))
            if strategy != 'lazy':
                played += scored
        if played:
            chapter_scores[chapter] = round(statistics.mean([r['score']['total'] for r in played]))
        # 本章的共性问题
        chapter_runs = [r for r in runs if r.get('chapter') == chapter and r['score']]
        if chapter_runs:
            hoard = statistics.mean([r['score']['hoard'] for r in chapter_runs])
            if hoard > 0.25:
                flags.append((1, f'第 {chapter} 章金币闲置时间占 {round(hoard * 100)}%：钱多却没东西可买（后期缺少花钱出口）'))
            calm = [p for r in chapter_runs for p in r['score']['pressures'][2:]]
            if calm and sum(p < PRESSURE_BAND[0] for p in calm) / len(calm) > 0.6:
                flags.append((1, f'第 {chapter} 章第 3 夜以后有 {round(100 * sum(p < PRESSURE_BAND[0] for p in calm) / len(calm))}% 的夜晚几乎无压力'))
            stuck = sum((r.get('bot') or {}).get('stuck', 0) for r in chapter_runs)
            if stuck:
                flags.append((0, f'第 {chapter} 章机器人共卡住 {stuck} 次（可能是地形或寻路死角，见各局 notes）'))
    for run in runs:
        errs = (run.get('errors') or []) + (run.get('pageErrors') or [])
        if errs:
            flags.append((3, f"{run['name']} 出现脚本错误：{errs[0][:160]}"))
    notice_total = Counter()
    for run in runs:
        for text, n in run.get('notices') or []:
            notice_total[text] += n
    for text in ('金币不足', '营地旁没有空位', '地块已被占用'):
        hits = sum(n for t, n in notice_total.items() if text in t)
        if hits > 30 * max(1, len(runs)) / 10:
            flags.append((0, f'提示「{text}」累计出现 {hits} 次（机器人操作被拒，可能是玩家也会碰到的摩擦点）'))

    overall = round(statistics.mean(chapter_scores.values())) if chapter_scores else 0
    flags.sort(key=lambda f: -f[0])
    md = render(runs, rows, flags, chapter_scores, overall)
    summary = {'overall': overall, 'chapters': chapter_scores, 'groups': rows, 'flags': [f for _, f in flags],
               'runs': [{k: r.get(k) for k in ('name', 'chapter', 'strategy', 'seed', 'result', 'lostReason', 'day', 'score')}
                        for r in runs]}
    if out:
        out = Path(out)
        (out / 'report.md').write_text(md, encoding='utf-8')
        (out / 'summary.json').write_text(json.dumps(summary, ensure_ascii=False, indent=1), encoding='utf-8')
    console = [f'总体验分 {overall}/100 · 各章 ' + ' '.join(f'第{c}章 {s}' for c, s in chapter_scores.items())]
    console += ['  ' + f for _, f in flags[:12]]
    if out:
        console.append(f'报告：{Path(out) / "report.md"}')
    summary['console'] = '\n'.join(console)
    return summary


def render(runs, rows, flags, chapter_scores, overall):
    lines = ['# 自动试玩报告', '',
             f'共 {len(runs)} 局 · 总体验分 **{overall}/100**（各章「均衡 / 龟缩 / 速攻」的平均体验分，「只守不建」只用来判断是否太简单）', '']
    lines += ['## 需要关注', '']
    lines += [f'- {f}' for _, f in flags] or ['- 没有发现明显问题']
    lines += ['', '## 各章 × 策略', '',
              '| 章 | 策略 | 局数 | 胜率 | 判定 | 过关天数(中位) | 失败天数(中位) | 体验分 | 完成 | 张力 | 节奏 | 经济 |',
              '|---|---|---|---|---|---|---|---|---|---|---|---|']
    for r in rows:
        lines.append(f"| {r['chapter']} | {STRATEGY_NAMES.get(r['strategy'], r['strategy'])} | {r['runs']} | {round(r['winRate'] * 100)}% | "
                     f"{r['verdict']} | {fmt(r['clearDay'])} | {fmt(r['failDay'])} | {r['score']} | {r['completion']} | "
                     f"{r['tension']} | {r['pacing']} | {r['economy']} |")
    # 里程碑
    lines += ['', '## 发展里程碑（中位数：第几天）', '', '| 章 | 策略 | ' + ' | '.join(n for _, n in MILESTONES) + ' |',
              '|---|---|' + '---|' * len(MILESTONES)]
    groups = defaultdict(list)
    for run in runs:
        groups[(run.get('chapter'), run.get('strategy'))].append(run)
    for (chapter, strategy), group in sorted(groups.items()):
        cells = []
        for key, _ in MILESTONES:
            days = [(r.get('milestones') or {}).get(key, {}).get('day') for r in group]
            hit = [d for d in days if d is not None]
            cells.append(fmt(median(hit)) + (f' ({len(hit)}/{len(group)})' if hit and len(hit) < len(group) else ''))
        lines.append(f'| {chapter} | {STRATEGY_NAMES.get(strategy, strategy)} | ' + ' | '.join(cells) + ' |')
    # 每局
    lines += ['', '## 每局明细', '', '每夜压力：0 = 毫发无伤，1 = 失守。`*` 为血月。', '',
              '| 局 | 结果 | 天数 | 体验分 | 人口峰值 | 国王阵亡 | 居民阵亡 | 每夜压力 | 截图 |', '|---|---|---|---|---|---|---|---|---|']
    for run in sorted(runs, key=lambda r: r.get('name', '')):
        s = run.get('score') or {}
        nights = run.get('nights') or []
        strip = ' '.join(f"{p}{'*' if n.get('blood') else ''}" for p, n in zip(s.get('pressures', []), nights))
        peak = max([x.get('people', 0) for x in run.get('samples') or [{}]] or [0])
        result = {'clear': '过关', 'lost': '失败', 'timeout': '超时', 'crash': '崩溃'}.get(run.get('result'), run.get('result'))
        if run.get('lostReason'):
            result += '：' + run['lostReason']
        shot = f"[图]({run['shot']})" if run.get('shot') else ''
        lines.append(f"| {run.get('name')} | {result} | {run.get('day', '—')} | {s.get('total', '—')} | {peak} | "
                     f"{run.get('kingDeaths', 0)} | {len(run.get('losses') or [])} | {strip} | {shot} |")
    lines += ['', '## 说明', '',
              '- 机器人只用玩家能做的操作：摇杆移动、空格自动瞄准攻击、招募、建造、升级、远征、取信物、召龙；不施法、不手动指定守位。',
              '- 机器人水平接近「会玩但不精细」的玩家：结论适合看相对变化（改动前后对比、章节之间对比），绝对胜率仅供参考。',
              '- 同一种子同一代码结果可复现；改了平衡后用同一批种子重跑即可对比。', '']
    return '\n'.join(lines)


def load(path):
    path = Path(path)
    runs = []
    if (path / 'runs.jsonl').exists():
        for line in (path / 'runs.jsonl').read_text(encoding='utf-8').splitlines():
            if line.strip():
                runs.append(json.loads(line))
    else:
        for file in sorted((path / 'runs').glob('*.json')):
            runs.append(json.loads(file.read_text(encoding='utf-8')))
    return runs


if __name__ == '__main__':
    target = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent.parent / 'playtest-report')
    result = report(load(target), target)
    print(result['console'])
