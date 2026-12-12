// VR LOCOMOTION, the arithmetic of it. In a headset the visitor's head is not
// at the rig's origin — they stand somewhere in their play area — so a turn
// has to pivot about the head, or the room would swing them sideways. And a
// thumbstick is an analogue axis, so a snap turn fires once per push and is
// re-armed only when the stick comes back near the centre.

/** Step of one snap turn, in radians (30°, the first round to try on the Focus 3). */
export const SNAP=Math.PI/6;
/** Walking speed with the thumbstick, in metres a second. Kept apart from the desktop 6.5 m/s: in a headset fast smooth motion is what makes people ill. */
export const XR_SPEED=1.6;
const FIRE=.7, REARM=.3, DEAD=.18;

/**
 * Turn the rig by `angle` about the head. The rig's yaw grows by `angle`, and
 * its origin swings round the head's floor position so the head stays put.
 */
export function turnAbout(rig:{x:number;z:number;yaw:number},head:{x:number;z:number},angle:number){
  const dx=rig.x-head.x, dz=rig.z-head.z, c=Math.cos(angle), s=Math.sin(angle);
  return {x:head.x+dx*c+dz*s, z:head.z-dx*s+dz*c, yaw:rig.yaw+angle};
}

/**
 * One reading of the turning stick. Returns the turn to make now (−1, 0 or 1,
 * left being positive like the desktop's ←) and whether the stick is armed for
 * the next one.
 */
export function snapTurn(axis:number,armed:boolean):{turn:-1|0|1;armed:boolean}{
  if(armed&&Math.abs(axis)>=FIRE)return {turn:axis<0?1:-1,armed:false};
  return {turn:0,armed:armed||Math.abs(axis)<=REARM};
}

/** A stick axis with its resting wobble removed and the rest rescaled to 0..1. */
export function deadzone(axis:number){
  const a=Math.abs(axis);
  return a<=DEAD?0:Math.sign(axis)*(a-DEAD)/(1-DEAD);
}

/** The floor-plane step for `speed·dt` along a look direction (x, z), forward being −stick y. */
export function stepAlong(look:{x:number;z:number},stick:number,dt:number,speed=XR_SPEED){
  const length=Math.hypot(look.x,look.z);
  const push=deadzone(stick);
  if(!length||!push)return {dx:0,dz:0};
  const d=-push*speed*dt/length;
  return {dx:look.x*d,dz:look.z*d};
}

/**
 * Where the rig's origin goes so the HEAD lands on `target`. In a headset the
 * visitor may stand a metre off the middle of their play area; putting the rig
 * itself on a gallery's arrival point would put them a metre beside it, or
 * through the doorway's jamb. `local` is the head's floor offset inside the rig.
 */
export function placeHead(target:{x:number;z:number},yaw:number,local:{x:number;z:number}){
  const c=Math.cos(yaw), s=Math.sin(yaw);
  return {x:target.x-(local.x*c+local.z*s), z:target.z-(-local.x*s+local.z*c)};
}

// TAKING A WORK IN HAND.

/** How close the grip must come to a work's bounds to take hold of it, in metres. */
export const REACH=.09;
/** Longest side a work keeps while held. Larger pictures shrink toward this about the hand, so a 2 m canvas does not swallow the room. */
export const HELD_MAX=1;
/** Seconds a released work takes to glide back to its place. */
export const RETURN_TIME=.35;

/** Distance from a point to an axis-aligned box (0 inside it). */
export function boxDistance(p:readonly [number,number,number],min:readonly [number,number,number],max:readonly [number,number,number]){
  let sum=0;
  for(let i=0;i<3;i++){const d=Math.max(min[i]-p[i],0,p[i]-max[i]);sum+=d*d;}
  return Math.sqrt(sum);
}

/** The scale a held work settles at: 1 up to `HELD_MAX`, then whatever brings its longest side to it. */
export function heldScale(size:readonly number[],limit=HELD_MAX){
  const longest=Math.max(...size);
  return longest>limit?limit/longest:1;
}

/** Ease for the glide home: quick to leave the hand, gentle to land. */
export const glide=(u:number)=>1-Math.pow(1-Math.min(1,Math.max(0,u)),3);
