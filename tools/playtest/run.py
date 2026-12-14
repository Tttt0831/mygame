"""《长夜归途》自动试玩批量运行器。

用 Edge 无头浏览器打开游戏，注入机器人（bot.js）和记录器（metrics.js），
按「章节 × 策略 × 种子」批量跑完整局，结果写到输出目录并自动打分（score.py）。

    python tools/playtest/run.py                       # 默认：第 1–5 章 × 均衡/龟缩/速攻/只守不建 × 3 个种子
    python tools/playtest/run.py -c 1,2 -s balanced -n 5 -w 4
    python tools/playtest/run.py -c 5 -s turtle -n 1 --watch --speed 4    # 开窗口实时看机器人玩
    python tools/playtest/score.py playtest-report     # 只重新打分

依赖：pip install playwright（使用本机 Edge，无需另装浏览器）。
"""
import argparse
import base64
import functools
import http.server
import json
import multiprocessing as mp
import os
import sys
import threading
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
STRATEGIES = ['balanced', 'turtle', 'rush', 'lazy']

SEED_SCRIPT = """(() => {
  let a = %d >>> 0;
  Math.random = function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  %s
})();"""
NO_LOOP = "window.requestAnimationFrame = () => 0;"


def serve(root):
    """在随机端口起一个只读静态服务器，返回端口。"""
    handler = functools.partial(QuietHandler, directory=str(root))
    httpd = Server(('127.0.0.1', 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd.server_address[1]


class Server(http.server.ThreadingHTTPServer):
    # 多个浏览器同时加载几十个脚本，默认 5 的连接队列会被挤爆
    request_queue_size = 256
    daemon_threads = True


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def open_game(browser, port, seed, loop=False, viewport=(1280, 860)):
    ctx = browser.new_context(viewport={'width': viewport[0], 'height': viewport[1]})
    ctx.add_init_script(SEED_SCRIPT % (seed, '' if loop else NO_LOOP))
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)[:600]))
    page.goto(f'http://127.0.0.1:{port}/index.html')
    page.wait_for_function('() => globalThis.lastStandGame')
    page.add_script_tag(path=str(HERE / 'bot.js'))
    page.add_script_tag(path=str(HERE / 'metrics.js'))
    return ctx, page, errors


def screenshot(page, path):
    data = page.evaluate("""() => { const g = S.game; g.camera.x = g.camp.x - 480; g.camera.y = g.camp.y - 300;
      g.state = g.state === 'lost' ? 'playing' : g.state; g.draw(); return document.querySelector('canvas').toDataURL(); }""")
    Path(path).write_bytes(base64.b64decode(data.split(',')[1]))


def run_job(job, port, browser, out, args):
    chapter, strategy, seed = job['chapter'], job['strategy'], job['seed']
    name = f'c{chapter}_{strategy}_s{seed}'
    ctx, page, errors = open_game(browser, port, seed)
    opts = {'chapter': chapter, 'strategy': strategy, 'veterans': job['veterans'], 'dt': args.dt}
    if args.max_day:
        opts['maxDay'] = args.max_day
    page.evaluate('o => { globalThis.S = LongNightPlaytest.session(o); }', opts)
    started = time.time()
    status = {}
    while True:
        status = page.evaluate('s => S.run(s)', args.chunk)
        if status['done'] or time.time() - started > args.timeout:
            break
    result = page.evaluate('() => S.finish()')
    if not status['done']:
        result['result'] = 'timeout'
        result['note'] = '超出实际运行时限'
    result.update(name=name, seed=seed, strategy=strategy, veterans=job['veterans'], wall=round(time.time() - started, 1),
                  pageErrors=errors[:10])
    if args.shots and (result['result'] != 'clear' or args.shots == 'all'):
        try:
            screenshot(page, out / 'shots' / f'{name}.png')
            result['shot'] = f'shots/{name}.png'
        except Exception as error:  # 截图失败不影响结果
            result['shotError'] = str(error)[:200]
    ctx.close()
    (out / 'runs' / f'{name}.json').write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding='utf-8')
    return result


def worker(jobs, port, out, args, queue):
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        browser = p.chromium.launch(channel=args.channel, headless=True)
        for job in jobs:
            try:
                result = run_job(job, port, browser, out, args)
            except Exception as error:
                result = {'name': f"c{job['chapter']}_{job['strategy']}_s{job['seed']}", 'chapter': job['chapter'],
                          'strategy': job['strategy'], 'seed': job['seed'], 'result': 'crash', 'errors': [str(error)[:800]]}
            queue.put(result)
        browser.close()


def watch(args, port):
    """开一个可见窗口，机器人在真实帧循环里玩，可加速。"""
    from playwright.sync_api import sync_playwright
    chapter = int(args.chapters.split(',')[0])
    strategy = args.strategies.split(',')[0]
    with sync_playwright() as p:
        browser = p.chromium.launch(channel=args.channel, headless=False)
        ctx, page, errors = open_game(browser, port, args.seed0, loop=True, viewport=(1280, 800))
        page.evaluate("""([o, speed]) => {
          globalThis.S = LongNightPlaytest.session(o);
          const g = S.game, update = g.update.bind(g);
          g.update = dt => { for (let i = 0; i < speed; i++) { S.bot.step(dt); g.speed = 1; update(dt); S.rec.tick(dt); } };
        }""", [{'chapter': chapter, 'strategy': strategy, 'veterans': veterans_for(args, chapter)}, args.speed])
        print('窗口已打开：关闭窗口或 Ctrl+C 结束。')
        try:
            while not page.is_closed():
                state = page.evaluate('() => [S.game.state, S.game.day, S.game.phase]')
                print('\r状态', state, end='', flush=True)
                if state[0] in ('lost', 'safe', 'won'):
                    break
                page.wait_for_timeout(2000)
            result = page.evaluate('() => S.finish()')
            print('\n结果', result['result'], result.get('lostReason') or '', '第', result['day'], '天')
            page.wait_for_timeout(4000)
        except Exception:
            pass
        browser.close()


def veterans_for(args, chapter):
    if args.veterans == 'auto':
        return 0 if chapter == 1 else 3
    return int(args.veterans)


def main():
    parser = argparse.ArgumentParser(description='《长夜归途》自动试玩 + 打分')
    parser.add_argument('-c', '--chapters', default='1,2,3,4,5', help='章节，逗号分隔，如 1,2,5')
    parser.add_argument('-s', '--strategies', default=','.join(STRATEGIES), help='策略：' + '/'.join(STRATEGIES))
    parser.add_argument('-n', '--seeds', type=int, default=3, help='每组跑几个随机种子')
    parser.add_argument('--seed0', type=int, default=1, help='第一个种子（换一批地图就改它）')
    parser.add_argument('-w', '--workers', type=int, default=max(1, min(6, (os.cpu_count() or 2) - 1)), help='并行浏览器数')
    parser.add_argument('-o', '--out', default=str(ROOT / 'playtest-report'), help='输出目录')
    parser.add_argument('--dt', type=float, default=0.05, help='每步模拟秒数（游戏允许的最大帧长 0.05）')
    parser.add_argument('--chunk', type=float, default=300, help='每次调用推进的游戏秒数')
    parser.add_argument('--timeout', type=float, default=900, help='单局实际运行时限（秒）')
    parser.add_argument('--max-day', type=int, default=0, help='最多玩到第几天（默认按章节目标）')
    parser.add_argument('--veterans', default='auto', help='开局老兵数：auto=第 1 章 0 人、其余 3 人（与过关可带 3 人一致）')
    parser.add_argument('--shots', choices=['fail', 'all', ''], default='fail', help='结束画面截图：失败局 / 全部 / 不截')
    parser.add_argument('--channel', default='msedge', help='浏览器：msedge / chrome / chromium')
    parser.add_argument('--watch', action='store_true', help='开窗口实时观看（只跑第一组）')
    parser.add_argument('--speed', type=int, default=3, help='观看模式倍速')
    args = parser.parse_args()

    port = serve(ROOT)
    if args.watch:
        return watch(args, port)

    out = Path(args.out)
    (out / 'runs').mkdir(parents=True, exist_ok=True)
    (out / 'shots').mkdir(exist_ok=True)
    chapters = [int(c) for c in args.chapters.split(',') if c.strip()]
    strategies = [s.strip() for s in args.strategies.split(',') if s.strip()]
    jobs = [{'chapter': c, 'strategy': s, 'seed': args.seed0 + k, 'veterans': veterans_for(args, c)}
            for c in chapters for s in strategies for k in range(args.seeds)]
    # 长局（召龙章节）先发，均衡负载
    jobs.sort(key=lambda j: -j['chapter'])
    workers = max(1, min(args.workers, len(jobs)))
    buckets = [jobs[i::workers] for i in range(workers)]
    queue = mp.Queue()
    procs = [mp.Process(target=worker, args=(bucket, port, out, args, queue)) for bucket in buckets]
    started = time.time()
    print(f'共 {len(jobs)} 局，{workers} 个浏览器并行，输出到 {out}')
    for proc in procs:
        proc.start()
    results = []
    while len(results) < len(jobs):
        try:
            result = queue.get(timeout=5)
        except Exception:
            if not any(proc.is_alive() for proc in procs):
                break
            continue
        results.append(result)
        tag = {'clear': '过关', 'lost': '失败', 'timeout': '超时', 'crash': '崩溃'}.get(result['result'], result['result'])
        extra = result.get('lostReason') or ''
        if result.get('errors'):
            extra += ' 脚本错误'
        print(f"[{len(results)}/{len(jobs)}] {result['name']}: {tag} 第 {result.get('day', '?')} 天 {extra}"
              f"（{result.get('wall', '?')} 秒）", flush=True)
    for proc in procs:
        proc.join(timeout=10)
    with open(out / 'runs.jsonl', 'w', encoding='utf-8') as f:
        for result in sorted(results, key=lambda r: r['name']):
            f.write(json.dumps(result, ensure_ascii=False) + '\n')
    print(f'全部完成，用时 {round(time.time() - started)} 秒')
    sys.path.insert(0, str(HERE))
    import score
    report = score.report(results, out)
    print(report['console'])


if __name__ == '__main__':
    mp.freeze_support()
    main()
