export const outcomeLabels:Readonly<Record<string,string>>;
export function caseState(events?:Record<string,string>,followUp?:unknown,closeMode?:string):{closed:boolean;returned:boolean;purchased:boolean;status:string};
export function canRecordOutcome(type:string,events?:Record<string,string>,followUp?:unknown,closeMode?:string):string;
export function lifecycleSummary(leads:{id:string;events?:Record<string,string>;closeMode?:string;caseEligible?:boolean}[],followUps:{id:string;createdAt?:string}[]):{pending:number;followed:number;returned:number;purchased:number};
