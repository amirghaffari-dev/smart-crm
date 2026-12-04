export type Lead = {id:string; name:string; priority:'High'|'Medium'|'Low'; reason:string; event:string; age:string; events?:Record<string,string>; nextAction?:string; caseEligible?:boolean; permittedChannels?:string[]; customerId?:string; contactPurpose?:string;closeMode?:'purchase'|'manual'};
export type FollowUp = {id:string; channel:string; note:string; createdAt?:string; status?:string};
export const leads: Lead[] = [
 {id:'sara',name:'Sara Ahmadi',priority:'High',reason:'Checkout unfinished for 48 hours',event:'Checkout started',age:'2 days ago'},
 {id:'arman',name:'Arman Karimi',priority:'Medium',reason:'Cart left open for 72 hours',event:'Added to cart',age:'3 days ago'},
 {id:'nima',name:'Nima Rezaei',priority:'Medium',reason:'14 days since delivery',event:'Order delivered',age:'14 days ago'},
];
export function record(rows:FollowUp[], followUp:FollowUp):FollowUp[] {
 if(!followUp.note.trim() || !followUp.channel || rows.some(row=>row.id===followUp.id)) return rows;
 return [...rows,{...followUp,note:followUp.note.trim()}];
}
export function counts(rows:FollowUp[]) {
 const followed=leads.filter(lead=>rows.some(row=>row.id===lead.id)).length;
 return {pending:leads.length-followed,followed,returned:1};
}