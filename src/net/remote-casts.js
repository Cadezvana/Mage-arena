import * as THREE from 'three';
import { HOMING_TTL } from '../homing.js';
import { spellFromNode } from '../spellbook.js';
import { substanceOf } from '../substance.js';

/** Rebuild other mages' spells for display only. Damage belongs to the caster. */
export function createRemoteCastRenderer({ spells, audio, player, isDead, getNet, tree, eyeHeight }) {
  return (msg) => {
    // Another mage cast a spell: draw it here, from their origin and direction.
    if (!msg || !msg.from) return;
    const origin = new THREE.Vector3(msg.x, msg.y, msg.z);
    const direction = new THREE.Vector3(msg.dx, msg.dy, msg.dz);
    if (direction.lengthSq() < 1e-6) return;
    direction.normalize();
    const node = tree.__index.nodes.get(msg.spellId);
    const ability = node ? spellFromNode(node) : null;
    const analysis = { substance: ability?.substance || substanceOf(msg.title || '', msg.element || 'arcane', ''), power: msg.power };
    spells.castCircle(origin, direction, msg.element);
    const targetId = msg.homingTarget;
    const remoteTarget = targetId && targetId !== getNet().getState().you
      ? getNet().remotes().find((r) => r.id === targetId) : null;
    const target = targetId === getNet().getState().you ? {
      id: targetId,
      get position() { return new THREE.Vector3(player.position.x, player.position.y - eyeHeight, player.position.z); },
      get alive() { return !isDead(); },
    } : remoteTarget ? {
      id: targetId,
      get position() { return remoteTarget.position; },
      get alive() { return getNet().isRemoteAlive(targetId); },
    } : null;
    const homing = target ? { target, turn: msg.homingTurn, ttl: HOMING_TTL } : null;
    if (msg.kind === 'manazone') {
      spells.raiseZone({ elements: msg.zoneElements || [msg.element], position: origin,
        rank: msg.zoneRank || 1, visualOnly: true });
    } else if (msg.kind === 'bolt' || !msg.kind) {
      spells.cast({
        element: msg.element || 'arcane',
        power: msg.power || 1,
        damage: 0,
        visualOnly: true,
        radiusScale: msg.radiusScale ?? 1,
        origin,
        direction,
        speed: msg.speed || 34,
        homing,
        range: msg.range ?? null,
        abilityBolt: msg.abilityBolt === true,
        splashRadius: msg.spellId === 'fire-fireball' && msg.abilityBolt ? 2.4 : 0,
        title: msg.title || 'Spell',
        spellId: msg.spellId || null,
        analysis,
        /*
         * Whose bolt this is. It lets the contact test skip the shooter's own
         * body, and tells `onPlayerContact` that a claim for this bolt belongs
         * to *them*, not to us — we never file hits on someone else's spell.
         */
        ownerId: msg.from,
      });
    } else {
      /*
       * A shaped spell on someone else's screen is drawn here with the same
       * delivery, but with its damage zeroed: the server is the only thing that
       * decides whether it hurt, and this copy exists purely so the arena looks
       * like two people fighting rather than two people firing into nothing.
       */
      spells.strike({
        element: msg.element || 'arcane',
        delivery: msg.kind,
        damage: 0,
        origin,
        direction,
        radius: ability?.radius ?? 0,
        radiusScale: msg.radiusScale ?? 1,
        range: msg.range ?? ability?.range ?? 30,
        spellId: msg.spellId || null,
        archetype: ability?.archetype, life: ability?.effectLife,
        duration: ability?.duration, constructDuration: ability?.duration,
        tier: ability?.tier, circle: ability?.circle, visualOnly: true, ownerId: msg.from,
        speed: msg.speed || 34,
        homing,
        title: msg.title || 'Spell',
        analysis,
      });
    }
    audio.cast(msg.element || 'arcane', msg.power || 1);
  };
}
