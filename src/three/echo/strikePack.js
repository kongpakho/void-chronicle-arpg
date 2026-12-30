// Compile the local game-specific tracks into the game. An unprepared
// checkout keeps the procedural rig and does not request any external URL.
const files=import.meta.glob('../../../art_raw/opengame/knight.json',{eager:true,import:'default'})
export const strikePack=Object.values(files)[0]
