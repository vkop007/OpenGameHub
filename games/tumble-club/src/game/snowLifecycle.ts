/** The sphere and four shared ornamental lumps fit inside 1.5 nominal radii;
 * keep the inert exit animation until even this conservative enclosing sphere
 * is beneath the sea. No live hazard or collision state is changed here. */
export function snowballSubmerged(y:number,radius:number,waterY:number){
  return y+radius*1.5<waterY;
}
