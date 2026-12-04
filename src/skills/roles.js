import { moveKind } from '../movement.js';
import { deliveryOf } from '../spellbook.js';
import { CONSTRUCTS } from '../constructs.js';

/** Navigation hints based on node stats and delivery, not exclusive classes or guarantees. */
export function abilityRoles(node) {
  if (!node || node.kind === 'core') return [];
  const result = new Set();
  const passive = node.passive || {};
  const effect = node.effect || {};
  const movement = { name: node.name, status: effect.status };
  const construct = CONSTRUCTS[node.id];
  if (node.ancient) ['Destruction', 'Protection', 'Utility'].forEach((role) => result.add(role));
  if ((node.type !== 'passive' && node.type !== 'transformation' && moveKind(movement)) || Number(passive.moveSpeed) > 1) result.add('Mobility');
  if (Number(effect.damage) > 0 || Number(passive.damage) > 1 || Number(passive.crit) > 0 || Number(passive.burn) > 0 || (construct && construct.kind !== 'wall')) result.add('Destruction');
  if (construct?.kind === 'wall' || Number(passive.healPower) > 1 || /\b(heal|heals|healing|regenerat\w*|mend\w*|restore\w*)\b/i.test(`${node.name || ''} ${node.combat || ''} ${node.desc || ''}`)) result.add('Protection');
  if (node.type === 'passive' && (Number(passive.manaCost) < 1 || Number(passive.cooldown) < 1 || Number(passive.manaRegen) > 1 || Number(passive.range) > 1 || Number(passive.aoe) > 1 || Number(passive.duration) > 1)) result.add('Utility');
  if (construct || (!effect.damage && deliveryOf(node) === 'self')) result.add('Utility');
  if (!result.size) result.add('Utility');
  return [...result];
}
