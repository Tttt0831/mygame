(function (root) {
  'use strict';

  const { SIZE, cell, center, distance } = root.LastStandMap;
  const { closest } = root.LongNightGeometry;
  const { REFUGEE_COST, residentMaxHp, attackRange } = root.LongNightRules;
  // escorts (2026-12-11): warriors or archers, 0–2 of them as the player sets, from a level-3 camp on
  const ESCORT = { level: 3, max: 2, roles: ['warrior', 'archer'] };
  // a quicker recruiting round (2026-12-13): 4 refugees a day alone and 6 with escorts (was 2 and 4),
  // up to 3 brought back on one trip (was 2), a brisker walk and a check twice as often
  const RECRUIT = { daily: 4, escorted: 6, party: 3, pace: 150, check: 0.4 };
  const threats = root.LastStandThreats;
  const nextCheck = new WeakMap();

  // automatic recruitment pays each refugee from the purse; coins left in the old recruitment fund
  // are returned to the purse the first time the board is read
  function board(game, initialize = false) {
    const shop = game.workshops?.get('priest');
    if (shop && initialize) shop.recruitment ??= { enabled: false, fund: 0, day: 0, count: 0, trip: null, guards: 1 };
    const order = shop?.recruitment;
    if (order?.fund > 0) { game.coins += order.fund; order.fund = 0; }
    if (order) {
      order.guards ??= 1;
      // older saves kept a single escort id
      if (order.trip && !order.trip.escorts) {
        order.trip.escorts = order.trip.escort != null ? [order.trip.escort] : [];
        delete order.trip.escort;
      }
    }
    return order;
  }

  function ready(site) { return site.remaining > 0 && !site.waitingFor && site.ready <= 0; }

  function trip(game) { return board(game)?.trip; }

  function inTrip(group, person) {
    return !!group && (group.priest === person.id || group.escorts.includes(person.id));
  }

  function member(game, person) {
    return inTrip(trip(game), person) || !!game.journey?.event?.guards?.includes(person.id);
  }

  function passenger(game, person) { return !!trip(game)?.passengers.includes(person.id); }

  function resident(game, id) { return game.residents.find(p => p.id === id && p.hp > 0); }

  function travellers(game, group) {
    return group.passengers.map(id => resident(game, id)).filter(p => p && !p.arrived);
  }

  function available(game, person) {
    return !game.journey?.event?.guards?.includes(person.id) && person.arrived && person.hp >= residentMaxHp(person) * 0.7 && !person.follow &&
      !game.raid?.team.includes(person) && distance(person, game.camp) < 210;
  }

  // the idle warriors and archers nearest the camp, as many as the order asks for
  function escorts(game, order = board(game)) {
    if (!order || game.camp.level < ESCORT.level) return [];
    return game.residents.filter(p => ESCORT.roles.includes(p.role) && available(game, p))
      .sort((a, b) => distance(a, game.camp) - distance(b, game.camp)).slice(0, order.guards);
  }

  function setGuards(game, delta) {
    const order = board(game, true);
    if (!order) return;
    order.guards = Math.max(0, Math.min(ESCORT.max, order.guards + delta));
  }

  function limit(game, group = trip(game)) {
    return (group ? group.escorts.length : escorts(game).length) ? RECRUIT.escorted : RECRUIT.daily;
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
    return back >= 0 && (out + back) * SIZE / 80 + 16 < game.phaseLeft;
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
      const priest = resident(game, group.priest), guards = group.escorts.map(id => resident(game, id));
      // losing an escort sends the whole party home
      if (!priest || priest.specialty === 'darkMage' || guards.some(g => !g) || game.night || game.defending ||
        !order.enabled || game.coins < REFUGEE_COST) group.target = null;
      const home = p => !p || distance(p, game.camp) < 52;
      if (group.target === null && home(priest) && guards.every(home) &&
        group.passengers.every(id => { const p = resident(game, id); return !p || p.arrived; })) order.trip = null;
    }
    if (!order.enabled || game.coins < REFUGEE_COST || game.night || game.defending || game.clock < (nextCheck.get(order) || 0) ||
      (order.trip && order.trip.target === null)) return;
    nextCheck.set(order, game.clock + RECRUIT.check);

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
      const next = group.passengers.length < RECRUIT.party && order.count < limit(game, group) && game.coins >= REFUGEE_COST &&
        chooseSite(game, priest, site);
      group.target = next ? next.cell : null;
      return;
    }

    const guards = escorts(game, order);
    if (order.count >= (guards.length ? RECRUIT.escorted : RECRUIT.daily)) return;
    const priest = closest(game.camp, game.residents, p => p.role === 'priest' && p.specialty !== 'darkMage' && available(game, p));
    if (!priest) return;
    const site = chooseSite(game, priest);
    if (site) order.trip = { priest: priest.id, escorts: guards.map(p => p.id), target: site.cell, passengers: [] };
  }

  function step(game, person, dt) {
    const group = trip(game);
    if (!inTrip(group, person)) return false;
    const returning = group.target === null;
    const priest = resident(game, group.priest);
    const homeDistance = distance(person, game.camp);
    person.activity = returning ? '招募队返回' : person === priest ? '前往难民营' : '随队护送';
    if (person !== priest && person.cooldown <= 0) {
      // archers shoot from their usual range; warriors keep to the priest's side
      const enemy = game.combatTarget(person, Math.max(33, attackRange(person)));
      if (enemy) { game.strike(person, enemy); return true; }
    }
    if (returning) {
      if (!game.night && travellers(game, group).some(p => distance(p, game.camp) > homeDistance + 70 && distance(p, person) > 70)) return true;
      if (homeDistance < 52) return !game.night;
      game.travelToWork(person, game.camp.cell, dt, RECRUIT.pace);
    } else if (person === priest && group.escorts.every(id => distance(resident(game, id) || priest, priest) < 105) &&
      travellers(game, group).every(p => distance(p, priest) < 86)) game.travelToWork(person, group.target, dt, RECRUIT.pace);
    else if (person !== priest && distance(person, priest) > 47) game.travel(person, priest, RECRUIT.pace + 20, dt);
    return true;
  }

  function follow(game, person, dt) {
    const group = trip(game);
    if (!group || !group.passengers.includes(person.id)) return false;
    if (group.target === null) {
      if (distance(person, game.camp) < 48) return false;
      person.activity = '随队返营';
      game.travelToWork(person, game.camp.cell, dt, RECRUIT.pace);
      return true;
    }
    const priest = resident(game, group.priest);
    if (!priest) return false;
    person.activity = '随队前进';
    if (distance(person, priest) > 32) game.travelToWork(person, cell(priest.x, priest.y), dt, RECRUIT.pace);
    return true;
  }

  root.LongNightRecruitment = { ESCORT, RECRUIT, board, ready, trip, member, passenger, limit, escorts, setGuards, update, step, follow };
})(globalThis);
