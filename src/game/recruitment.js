(function (root) {
  'use strict';

  const { SIZE, cell, center, distance } = root.LastStandMap;
  const { closest } = root.LongNightGeometry;
  const { REFUGEE_COST, MAX_CAMP_LEVEL, residentMaxHp } = root.LongNightRules;
  const threats = root.LastStandThreats;
  const nextCheck = new WeakMap();

  function board(game, initialize = false) {
    const shop = game.workshops?.get('priest');
    if (shop && initialize) shop.recruitment ??= { enabled: false, fund: 0, day: 0, count: 0, trip: null };
    return shop?.recruitment;
  }

  function ready(site) { return site.remaining > 0 && !site.waitingFor && site.ready <= 0; }

  function trip(game) { return board(game)?.trip; }

  function member(game, person) {
    const group = trip(game);
    return !!group && (group.priest === person.id || group.escort === person.id);
  }

  function passenger(game, person) { return !!trip(game)?.passengers.includes(person.id); }

  function resident(game, id) { return game.residents.find(p => p.id === id && p.hp > 0); }

  function travellers(game, group) {
    return group.passengers.map(id => resident(game, id)).filter(p => p && !p.arrived);
  }

  function available(game, person) {
    return person.arrived && person.hp >= residentMaxHp(person) * 0.7 && !person.follow &&
      !game.raid?.team.includes(person) && distance(person, game.camp) < 210;
  }

  function escort(game) {
    if (game.camp.level < MAX_CAMP_LEVEL) return null;
    return closest(game.camp, game.residents, p => p.role === 'warrior' && available(game, p));
  }

  function limit(game, group = trip(game)) {
    return (group ? group.escort : escort(game)) ? 4 : 2;
  }

  function routeSteps(game, from, to) {
    if (from < 0 || game.nav.blocked(to, true)) return -1;
    let at = from, steps = 0;
    while (at >= 0) {
      const point = center(at);
      if (game.map.nests.some(n => n.hp > 0 && distance(point, n) < threats.radius(n) + 20) ||
        game.satelliteNests.some(n => n.hp > 0 && distance(point, n) < threats.satelliteRadius(n) + 20) ||
        game.enemies.some(e => e.hp > 0 && !e.retreated && distance(point, e) < 90)) return -1;
      if (at === to) return steps;
      at = game.nav.next(at, to, false, true);
      steps++;
    }
    return -1;
  }

  function canReach(game, from, site) {
    if (threats.refugeePeril(game, site)) return false;
    const out = routeSteps(game, cell(from.x, from.y), site.cell);
    if (out < 0) return false;
    const back = routeSteps(game, site.cell, game.camp.cell);
    return back >= 0 && (out + back) * SIZE / 55 + 16 < game.phaseLeft;
  }

  function chooseSite(game, from, exclude = null) {
    return closest(from, game.map.refugees, p => p !== exclude && ready(p) && game.exploration.has(p) && canReach(game, from, p));
  }

  function update(game) {
    const order = board(game);
    if (!order) return;
    if (order.day !== game.day) { order.day = game.day; order.count = 0; }
    if (game.gathering || game.dragon) { order.trip = null; return; }
    const group = order.trip;
    if (group) {
      const priest = resident(game, group.priest), guard = resident(game, group.escort);
      if (!priest || priest.specialty === 'darkMage' || group.escort && !guard || game.night || game.defending ||
        !order.enabled || order.fund < REFUGEE_COST) group.target = null;
      const home = p => !p || distance(p, game.camp) < 52;
      if (group.target === null && home(priest) && home(guard) &&
        group.passengers.every(id => { const p = resident(game, id); return !p || p.arrived; })) order.trip = null;
    }
    if (!order.enabled || order.fund < REFUGEE_COST || game.night || game.defending || game.clock < (nextCheck.get(order) || 0) ||
      (order.trip && order.trip.target === null)) return;
    nextCheck.set(order, game.clock + 0.8);

    if (order.trip) {
      const site = game.map.refugees.find(p => p.cell === group.target);
      const priest = resident(game, group.priest);
      if (!site || !ready(site) || !priest || priest.hp < residentMaxHp(priest) * 0.5 || !canReach(game, priest, site)) {
        group.target = null;
        return;
      }
      if (distance(priest, site) > 35 || order.count >= limit(game, group)) return;
      const newcomer = game.recruit(site, order);
      if (!newcomer) return;
      order.count++;
      group.passengers.push(newcomer.id);
      const next = group.escort && group.passengers.length < 2 && order.count < limit(game, group) && order.fund >= REFUGEE_COST &&
        chooseSite(game, priest, site);
      group.target = next ? next.cell : null;
      return;
    }

    const guard = escort(game);
    if (order.count >= (guard ? 4 : 2)) return;
    const priest = closest(game.camp, game.residents, p => p.role === 'priest' && p.specialty !== 'darkMage' && available(game, p));
    if (!priest) return;
    const site = chooseSite(game, priest);
    if (site) order.trip = { priest: priest.id, escort: guard?.id ?? null, target: site.cell, passengers: [] };
  }

  function step(game, person, dt) {
    if (!member(game, person)) return false;
    const group = trip(game), returning = group.target === null;
    const priest = resident(game, group.priest);
    const homeDistance = distance(person, game.camp);
    person.activity = returning ? '招募队返回' : person === priest ? '前往难民营' : '随队护送';
    if (person !== priest && person.cooldown <= 0) {
      const enemy = game.combatTarget(person, 33);
      if (enemy) { game.strike(person, enemy); return true; }
    }
    if (returning) {
      if (!game.night && travellers(game, group).some(p => distance(p, game.camp) > homeDistance + 70 && distance(p, person) > 70)) return true;
      if (homeDistance < 52) return !game.night;
      game.travelToWork(person, game.camp.cell, dt);
    } else if (person === priest && (!group.escort || distance(resident(game, group.escort), priest) < 105) &&
      travellers(game, group).every(p => distance(p, priest) < 86)) game.travelToWork(person, group.target, dt);
    else if (person !== priest && distance(person, priest) > 47) game.travel(person, priest, 129, dt);
    return true;
  }

  function follow(game, person, dt) {
    const group = trip(game);
    if (!group || !group.passengers.includes(person.id)) return false;
    if (group.target === null) {
      if (distance(person, game.camp) < 48) return false;
      person.activity = '随队返营';
      game.travelToWork(person, game.camp.cell, dt);
      return true;
    }
    const priest = resident(game, group.priest);
    if (!priest) return false;
    person.activity = '随队前进';
    if (distance(person, priest) > 32) game.travelToWork(person, cell(priest.x, priest.y), dt);
    return true;
  }

  root.LongNightRecruitment = { board, ready, trip, member, passenger, limit, update, step, follow };
})(globalThis);
