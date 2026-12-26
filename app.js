const roles=['跟診','櫃二','櫃一','藥助'],shifts=['早診','午診','晚診'],week=['日','一','二','三','四','五','六'];
const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const groups={day:'早午診工讀生',night:'晚診工讀生',unset:'尚未分組'};
const groupShifts={day:[0,1],night:[2],unset:[]};
function groupOf(p){if(p.group==='day'||p.group==='night')return p.group;if(p.shifts.length&&p.shifts.every(s=>s===0||s===1))return 'day';if(p.shifts.length&&p.shifts.every(s=>s===2))return 'night';return 'unset'}
function allowedShifts(p){return p.shifts.filter(s=>groupShifts[groupOf(p)].includes(s))}
const sample=Array.from({length:10},(_,i)=>({id:'s'+i,name:'工讀生 '+String.fromCharCode(65+i),roles:[0,1,2,3],group:i<6?'day':'night',shifts:i<6?[0,1]:[2],max:0}));
const configDefault=()=>({weekday:[[1,1,1,0],[1,1,1,0],[1,1,1,0]],weekend:[[1,1,1,1],[1,1,1,1],[0,0,0,0]],daily:2,holidays:[],closed:[]});
let state;try{state=JSON.parse(localStorage.getItem('clinic-roster-v1'))}catch{}if(!state||!Array.isArray(state.staff)||!state.months)state={staff:sample,months:{}};
let month='2027-01',tab='roster',selectedStaff=state.staff[0]?.id,filter='all';
const monthInput=$('#month');monthInput.value=month;
function m(){return state.months[month]??=( {leaves:{},support:{},emergency:{},substitutions:{},config:configDefault(),schedule:{},generated:false} )}
function save(){localStorage.setItem('clinic-roster-v1',JSON.stringify(state))}
function persist(){save();render()}
function notify(s){const t=$('#toast');t.textContent=s;t.classList.add('show');clearTimeout(notify.t);notify.t=setTimeout(()=>t.classList.remove('show'),2600)}
function dateList(){const [y,mo]=month.split('-').map(Number);return Array.from({length:new Date(y,mo,0).getDate()},(_,i)=>{const day=i+1,dow=new Date(y,mo-1,day).getDay();return {day,dow,weekend:dow===0||dow===6||m().config.holidays.includes(day)}})}
function isHoliday(day){const [y,mo]=month.split('-').map(Number);let dow=new Date(y,mo-1,day).getDay();return dow===0||dow===6||m().config.holidays.includes(day)}
function servingGroup(day,s){return isHoliday(day)?(s===2?null:'night'):(s===2?'night':'day')}
function normalShifts(p,day){return isHoliday(day)?(groupOf(p)==='night'?[0,1]:[]):allowedShifts(p)}
function crossShift(p,day,shift){let g=servingGroup(day,shift);return !!g&&groupOf(p)!=='unset'&&g!==groupOf(p)}
function isSupportAssignment(id,k,flags=m().substitutions||{}){if(flags[k.key]===id)return true;let p=state.staff.find(p=>p.id===id);return !!p&&crossShift(p,k.d,k.s)}
function supportEnabled(id,day,shift){return !!m().support?.[id]?.includes(day+'-'+shift)}
function dateAllowedShifts(p,day){return [...new Set([...normalShifts(p,day),...[0,1,2].filter(s=>crossShift(p,day,s)&&supportEnabled(p.id,day,s))])]}
function toggleSupport(id,day,shift){let p=state.staff.find(p=>p.id===id);if(!p||!crossShift(p,day,shift)||emergencyLeave(id,day,shift))return;let z=m(),key=day+'-'+shift,arr=(z.support??={})[id]??=[];if(arr.includes(key)&&!leave(id,day,shift))z.support[id]=arr.filter(k=>k!==key);else{z.support[id]=[...new Set([...arr,key])];z.leaves[id]=(z.leaves[id]||[]).filter(k=>k!==key)}persist()}
function supportCount(p){return (m().support?.[p.id]||[]).filter(k=>{let [d,s]=k.split('-').map(Number);return crossShift(p,d,s)&&!leave(p.id,d,s)}).length}

function req(d,s){return (d.weekend&&s===2)||m().config.closed.includes(d.day+'-'+s)?[0,0,0,0]:m().config[d.weekend?'weekend':'weekday'][s]}
function slots(){let a=[];for(const d of dateList())for(let s=0;s<3;s++)req(d,s).forEach((n,r)=>{for(let i=0;i<n;i++)a.push({d:d.day,s,r,i,key:[d.day,s,r,i].join('-')})});return a}
function emergencyLeave(id,d,s){return !!m().emergency?.[id]?.includes(d+'-'+s)}
function leave(id,d,s){return !!m().leaves[id]?.includes(d+'-'+s)||emergencyLeave(id,d,s)}
function qualified(p,k){return p.roles.includes(k.r)&&dateAllowedShifts(p,k.d).includes(k.s)&&!leave(p.id,k.d,k.s)}
function shiftRole(k){return k.s*4+k.r}
function roleBoundaries(){
 let original=month,[y,mo]=month.split('-').map(Number),result={prev:{},next:{},attendance:{},lastDay:new Date(y,mo,0).getDate()};
 try{for(let [offset,label] of [[-1,'prev'],[1,'next']]){let d=new Date(y,mo-1+offset,1),key=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'),z=state.months[key];if(!z)continue;month=key;let day=label==='prev'?dateList().length:1;for(let k of slots()){let id=z.schedule[k.key];if(!id)continue;let support=isSupportAssignment(id,k,z.substitutions||{}),relative=label==='prev'?k.d-dateList().length:k.d+result.lastDay;
 let entry=result.attendance[id]??={days:new Set(),regular:new Set()};
 entry.days.add(relative);if(!support)entry.regular.add(relative);
 if(k.d===day&&!support)(result[label][id]??=new Set()).add(shiftRole(k))
 }}}finally{month=original}return result
}
function rolePairs(h,id,bounds,flags=m().substitutions||{}){
 let bad=new Set(),pairs=0;for(let i=0;i<h.length;i++){let a=h[i];if(a.d===1&&bounds.prev[id]?.has(shiftRole(a))&&!isSupportAssignment(id,a,flags)){bad.add(a.key);pairs++}if(a.d===bounds.lastDay&&bounds.next[id]?.has(shiftRole(a))&&!isSupportAssignment(id,a,flags)){bad.add(a.key);pairs++}
 for(let j=i-1;j>=0;j--){let b=h[j],diff=a.d-b.d;if(diff>1)break;if(a.r===b.r&&((diff===1&&a.s===b.s&&!isSupportAssignment(id,a,flags)&&!isSupportAssignment(id,b,flags))||(diff===0&&j===i-1))){bad.add(a.key);bad.add(b.key);pairs++}}
 }return {keys:[...bad],pairs}
}
// 診所自訂規則：一般排班最多連續出勤五天。
// 出勤日按日期去重；支援／代班也計入出勤日，但本身不受五天上限限制。
const MAX_CONSECUTIVE_DAYS=5;
function attended(c,d){return !!c.days[d]||c.externalDays.has(d)}
function precedingWorkDays(c,d){let n=0;while(attended(c,d-1-n))n++;return n}
function attendanceWarning(c,d){
 let n=precedingWorkDays(c,d)+1;
 return n>6?'已連續出勤 '+n+' 天，請確認法定例假、休息日及實際出勤':n>5?'已連續出勤 '+n+' 天（支援例外），請確認例休安排':''
}
function counts(schedule=m().schedule,bounds=roleBoundaries(),flags=m().substitutions||{}){let out={};for(const p of state.staff)out[p.id]={total:0,role:[0,0,0,0],shift:[0,0,0],days:{},regularDays:{},same:{},history:[],roleIssues:[],rolePairs:0,externalDays:bounds.attendance?.[p.id]?.days||new Set(),externalRegularDays:bounds.attendance?.[p.id]?.regular||new Set(),supportKeys:new Set()};for(const k of slots()){const p=out[schedule[k.key]];if(p){p.total++;p.role[k.r]++;p.shift[k.s]++;p.days[k.d]=(p.days[k.d]||0)+1;if(!isSupportAssignment(schedule[k.key],k,flags))p.regularDays[k.d]=(p.regularDays[k.d]||0)+1;else p.supportKeys.add(k.key);p.same[k.d+'-'+k.s]=(p.same[k.d+'-'+k.s]||0)+1;p.history.push(k)}}for(const [id,c] of Object.entries(out)){let f=rolePairs(c.history,id,bounds,flags);c.roleIssues=f.keys;c.rolePairs=f.pairs}return out}
const holidaySwap=[3,2,1,0];
function pairedRoleAllowed(day,r1,r2){return isHoliday(day)?holidaySwap[r1]===r2:r1!==r2}
function pairedDay(d){let date={day:d,weekend:isHoliday(d)};return req(date,0).some(Boolean)&&req(date,1).some(Boolean)}
function problem(k,sch=m().schedule,ct=counts(sch)){let id=sch[k.key],p=state.staff.find(p=>p.id===id);if(!p)return '缺人';let c=ct[id];if(!dateAllowedShifts(p,k.d).includes(k.s))return '班別組別不符或未分組';if(!qualified(p,k))return '預假或資格不符';if(c.same[k.d+'-'+k.s]>1)return '同診重複';if(k.s<2&&pairedDay(k.d)){let other=c.history.find(v=>v.d===k.d&&v.s===1-k.s);if(!other)return '早午診出勤人員不一致';if(isHoliday(k.d)&&!pairedRoleAllowed(k.d,k.r,other.r))return '假日固定職位互換違規'}if(!c.supportKeys.has(k.key)&&precedingWorkDays(c,k.d)>=MAX_CONSECUTIVE_DAYS)return '一般排班連續出勤逾五天';if(c.regularDays[k.d]>m().config.daily)return '一般排班超過每日上限';if(p.max&&c.total>p.max)return '超過每月上限';if(c.roleIssues.includes(k.key))return '同日連續／隔日同診同職位違規';return ''}
function groupGap(ct,g){let vals=state.staff.filter(p=>groupOf(p)===g&&p.roles.includes(0)).map(p=>ct[p.id].role[0]);return vals.length?Math.max(...vals)-Math.min(...vals):0}
function histories(all,sch){let h=Object.fromEntries(state.staff.map(p=>[p.id,[]]));for(const k of all){let id=sch[k.key];if(h[id])h[id].push(k)}return h}
function repeats(h){return h.reduce((n,k,i)=>n+(i>0&&h[i-1].r===k.r?1:0),0)}
// 每人每月最低診次：未設定時為 0；所有已排診次（含支援）計入。
function minimumShifts(p){return Math.min(93,Math.max(0,Math.floor(Number(p.min)||0)))}
function minimumDeficit(p,c){return Math.max(0,minimumShifts(p)-c.total)}
function minimumShortages(ct){return state.staff.filter(p=>minimumDeficit(p,ct[p.id])>0).map(p=>({name:p.name,minimum:minimumShifts(p),total:ct[p.id].total,short:minimumDeficit(p,ct[p.id])}))}
function summary(){let a=slots(),ct=counts(),filled=a.filter(k=>m().schedule[k.key]&&state.staff.some(p=>p.id===m().schedule[k.key])).length;let bad=a.filter(k=>problem(k,m().schedule,ct)).length;let gap=Math.max(groupGap(ct,'day'),groupGap(ct,'night'));return {a,ct,filled,bad,gap,repeat:Object.values(histories(a,m().schedule)).reduce((n,h)=>n+repeats(h),0)}}
function head(title,desc,actions=''){return '<div class="pagehead"><div><h1>'+title+'</h1><p>'+desc+'</p></div><div class="actions">'+actions+'</div></div>'}
function metric(l,v,n='',warn=false){return '<div class="metric '+(warn?'warn':'')+'"><span>'+l+'</span><strong>'+v+' <small>'+n+'</small></strong></div>'}
const printRoles=[2,1,0,3],roleLabels=['跟診','櫃檯二','櫃檯一','藥助'];
const nameColors=['#55565a','#943c25','#9d43bd','#2b6b39','#bd681b','#1803bb','#2b67b3','#be28a5','#6558a4','#147b7c','#8a2e64','#a04a16','#225a96','#55731d','#6b4b2b','#a52737','#353c8f'];
function employeeColor(id){let h=0;for(let v of String(id))h=(Math.imul(h,31)+v.charCodeAt(0))>>>0;return nameColors[h%nameColors.length]}
function weekDates(){let [y,mo]=month.split('-').map(Number);return [dateList().map(d=>({month,day:d.day,dow:d.dow,year:y,mo}))]}
function weekSnapshots(weeks){let months=[...new Set(weeks.flat().map(d=>d.month))],out={};let original=month;
  try{for(let key of months){let prior=!!state.months[key];month=key;let z=m(),a=slots(),ct=counts(),days=dateList();out[key]={generated:z.generated,days:Object.fromEntries(days.map(d=>[d.day,d])),cells:{}};for(let k of a){let id=z.schedule[k.key],p=state.staff.find(p=>p.id===id);(out[key].cells[k.d+'-'+k.s+'-'+k.r]??=[]).push({key:k.key,name:p?.name,id:p?.id,support:!!p&&isSupportAssignment(p.id,k,z.substitutions||{}),issue:problem(k,z.schedule,ct)||(p?attendanceWarning(ct[p.id],k.d):'')});}if(!prior&&key!==original)delete state.months[key]}}finally{month=original}return out}
function rosterWeekData(){let weeks=weekDates(),snaps=weekSnapshots(weeks);return weeks.map(w=>w.map(d=>({...d,holiday:snaps[d.month].days[d.day].weekend,generated:snaps[d.month].generated,rows:shifts.map((_,si)=>roles.map((_,r)=>snaps[d.month].cells[d.day+'-'+si+'-'+r]||[]))})))}
function weekRows(w){return shifts.flatMap((_,si)=>printRoles.filter(r=>r!==3||w.some(d=>d.rows[si][r].length)).map(r=>({si,r})))}
function weekTitle(d,full=true){return (full?(d.year-1911)+'年':'')+d.mo+'月份'}
function renderWeek(w){let rows=weekRows(w),headers='',last=null;
 for(let i=0;i<w.length;){let j=i+1;while(j<w.length&&w[j].month===w[i].month)j++;headers+='<th class="monthtitle" colspan="'+(j-i)+'">'+weekTitle(w[i],!last||last.year!==w[i].year)+'</th>';last=w[i];i=j}
 let body=rows.map(({si,r},i)=>{let first=i===0||rows[i-1].si!==si,span=rows.filter(x=>x.si===si).length;
 let content=w.map(d=>{let dayClosed=d.rows.every(x=>x.every(c=>!c.length)),shiftClosed=d.rows[si].every(c=>!c.length);
  if(dayClosed)return i===0?'<td class="full-closed" rowspan="'+rows.length+'"><span>休診</span></td>':'';
  if(shiftClosed)return first?'<td class="'+(d.holiday&&si===2?'holiday-closed':'shift-closed')+'" rowspan="'+span+'"><span>休診</span></td>':'';
  let cells=d.rows[si][r];if(!cells.length)return '<td class="week-cell no-role"></td>';
  return '<td class="week-cell '+(d.month!==month?'adjacent':'')+'">'+cells.map(c=>'<button class="week-name '+(c.issue?'week-missing':'')+'" style="--name-color:'+employeeColor(c.id||'')+'" data-slot="'+c.key+'" data-slot-month="'+d.month+'" title="'+esc(c.issue||'點擊更換工讀生')+'">'+esc(c.name||(!d.generated&&d.month!==month?'未排班':'未安排'))+(c.issue&&c.name?' ⚠':'')+(c.support?'<small class="support-mark">支援</small>':'')+'</button>').join('')+(cells.length===1?'<div class="blank-line" aria-hidden="true"></div>':'')+'</td>'
 }).join('');
 return '<tr class="'+(first?'shift-start':'')+'">'+(first?'<th class="week-shift" rowspan="'+span+'">'+shifts[si]+'</th>':'')+'<th class="week-role">'+roleLabels[r]+'</th>'+content+'</tr>'
 }).join('');
 return '<div class="week-print"><table class="week-table month-table" style="--days:'+w.length+'"><colgroup><col class="shift-col"><col class="role-col"><col span="'+w.length+'" class="day-col"></colgroup><thead><tr><th colspan="2"></th>'+headers+'</tr><tr><th></th><th>日期</th>'+w.map(d=>'<th class="'+(d.holiday?'holiday-head':'')+'">'+d.day+'</th>').join('')+'</tr><tr><th></th><th>職務</th>'+w.map(d=>'<th class="'+(d.holiday?'holiday-head':'')+'">'+week[d.dow]+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table></div>'
}
function weeklyPanel(){let w=rosterWeekData()[0];return '<section class="panel week-panel"><div class="paneltitle no-print"><h2>'+weekTitle(w[0])+' 完整班表</h2><div class="legend"><span>左右滑動查看整月・點擊姓名調班</span><span class="closed-key">休診</span><span class="tag support-tag">支援</span></div></div>'+renderWeek(w)+'</section>'}
function roster(){let {a,ct,filled,bad,gap,repeat}=summary(),z=m();
 return head('月排班總覽','早午診同一批人員、職位輪替；假日固定跟診↔藥助、櫃一↔櫃二，晚診休診。','<button onclick="exportCSV()">匯出 CSV</button><button onclick="window.print()">列印班表</button><button class="primary" onclick="generate()">整月自動排班</button>')+
 '<div class="metrics">'+metric('工讀生人數',state.staff.length,'人')+metric('已排診次',filled,'/ '+a.length)+metric('待處理職位',bad,'個',bad>0)+metric('組內跟診最大差距',gap,'次',gap>1)+'</div>'+
 (!z.generated?'<div class="notice">這是尚未排班的月份。請先在「工讀生管理」確認名單，再輸入「每月預假」並執行自動排班。</div>':bad?'<div class="notice warn">有 '+bad+' 個職位尚未排滿或存在衝突。請調整預假、人力或個別班次；系統不會自動忽略預假。</div>':'')+
 (z.generated&&minimumShortages(ct).length?'<div class="notice warn"><b>最低排班診次不足：</b>'+minimumShortages(ct).map(v=>esc(v.name)+'（已排 '+v.total+'／最低 '+v.minimum+'，差 '+v.short+' 診）').join('、')+'。系統不會為補足診次而忽略既有排班限制。</div>':'')+weeklyPanel()+
 '<section class="panel stats-panel"><div class="paneltitle"><h2>公平分配統計</h2><span class="subtle">各組內平衡；同日連續／隔日同診同職位違規 '+Object.values(ct).reduce((n,c)=>n+c.rolePairs,0)+' 次</span></div><div class="tablewrap"><table><thead><tr><th>工讀生</th><th>組別</th><th>總診次</th><th>最低診次</th><th>跟診</th><th>櫃二</th><th>櫃一</th><th>藥助</th><th>跨組支援</th><th>預假診次</th></tr></thead><tbody>'+[...state.staff].sort((a,b)=>groupOf(a).localeCompare(groupOf(b))).map(p=>{let c=ct[p.id];return '<tr><td class="staffname"><span class="avatar">'+esc(p.name.slice(-1))+'</span>'+esc(p.name)+'</td><td><span class="tag '+(groupOf(p)==='day'?'role0':groupOf(p)==='night'?'role1':'role3')+'">'+groups[groupOf(p)]+'</span></td><td>'+c.total+'</td><td>'+ (minimumShifts(p)?minimumShifts(p)+(c.total<minimumShifts(p)&&z.generated?'（差 '+minimumDeficit(p,c)+'）':''):'不限制')+'</td><td><div class="bar"><div class="bartrack"><div class="barfill" style="width:'+Math.min(100,c.role[0]/Math.max(1,...Object.values(ct).map(c=>c.role[0]))*100)+'%"></div></div><b>'+c.role[0]+'</b></div></td>'+c.role.slice(1).map(n=>'<td>'+n+'</td>').join('')+'<td>'+c.history.filter(k=>crossShift(p,k.d,k.s)).length+'</td><td>'+(z.leaves[p.id]?.length||0)+'</td></tr>'}).join('')+'</tbody></table></div></section>'}
function staff(){return head('工讀生管理','設定早午診／晚診組別、職位資格及每月最低、最高診次。','<button onclick="backup()">備份資料</button><button onclick="document.querySelector(\'#importFile\').click()">匯入備份</button><button class="primary" onclick="editStaff()">新增工讀生</button>')+'<div class="notice">平日優先各組原本診別；若可跨組支援，請在每月預假設定指定日期。假日早午診優先晚診組，早午診組可開放支援。</div><section class="panel"><div class="tablewrap"><table><thead><tr><th>姓名</th><th>組別</th><th>可負責職位</th><th>平日可上診別</th><th>假日可上診別</th><th>每月最低</th><th>每月上限</th><th>操作</th></tr></thead><tbody>'+state.staff.map(p=>'<tr><td><span class="avatar">'+esc(p.name.slice(-1))+'</span><b>'+esc(p.name)+'</b></td><td><span class="tag '+(groupOf(p)==='day'?'role0':groupOf(p)==='night'?'role1':'role3')+'">'+groups[groupOf(p)]+'</span></td><td>'+p.roles.map(r=>'<span class="tag role'+r+'">'+roles[r]+'</span> ').join('')+'</td><td>'+(allowedShifts(p).map(s=>shifts[s]).join('、')||'請設定組別')+'</td><td>'+(groupOf(p)==='night'?'早診、午診':groupOf(p)==='day'?'經開放可支援':'請設定組別')+'</td><td>'+(minimumShifts(p)||'不限')+'</td><td>'+(p.max||'不限')+'</td><td><button data-edit="'+esc(p.id)+'">編輯</button> <button class="danger" data-del="'+esc(p.id)+'">刪除</button></td></tr>').join('')+'</tbody></table></div></section>'}
function leavePage(){if(!state.staff.length)return head('每月預假','請先新增工讀生。');let p=state.staff.find(p=>p.id===selectedStaff)||state.staff[0];selectedStaff=p.id;let dates=dateList();return head('每月預假','早午診均開診時須為同一批人員，任一診預假即不安排兩診；點選本組診別切換預假；點選他組診別可開放或取消跨組支援。假日早午診組也可指定支援。','<button onclick="clearLeave()">清除該人本月預假</button>')+'<section class="panel"><div class="paneltitle"><div class="field" style="max-width:280px"><label>選擇工讀生</label><select onchange="selectedStaff=this.value;render()">'+state.staff.map(q=>'<option value="'+esc(q.id)+'" '+(q.id===p.id?'selected':'')+'>'+esc(q.name)+'・'+groups[groupOf(q)]+'（'+(m().leaves[q.id]?.length||0)+' 診預假・'+supportCount(q)+' 診可支援）</option>').join('')+'</select></div><div class="legend"><span class="tag">可排班</span><span class="tag" style="background:#ffe8e2;color:#a34632">預假</span><span class="tag support-tag">可支援</span><span class="tag" style="color:#64777f">未開放支援</span></div></div><div class="panelbody calendarwrap"><div class="calendar">'+week.map(w=>'<div class="dow">'+w+'</div>').join('')+'<div></div>'.repeat(dates[0].dow)+dates.map(d=>'<div class="day '+(d.weekend?'weekend':'')+'"><button class="all" data-leave="'+d.day+'-all">'+d.day+' 日</button><div class="leaveslots">'+shifts.map((s,i)=>{let cross=crossShift(p,d.day,i),off=leave(p.id,d.day,i),enabled=supportEnabled(p.id,d.day,i);if(cross&&emergencyLeave(p.id,d.day,i))return '<button class="off" disabled title="臨時缺席，請至臨時代班解除">'+s+' 缺席</button>';if(cross)return '<button class="'+(off&&enabled?'off':enabled?'support-on':'support-off')+'" data-support="'+d.day+'-'+i+'" title="'+(enabled?'點選取消支援或解除預假':'點選開放跨組支援')+'">'+s+' '+(enabled?(off?'預假':'可支援'):'支援？')+'</button>';return '<button class="'+(off?'off':'')+'" '+(emergencyLeave(p.id,d.day,i)?'disabled title="臨時缺席，請至臨時代班解除"':'')+' data-leave="'+d.day+'-'+i+'" '+(!normalShifts(p,d.day).includes(i)?'disabled title="非此組診別"':'')+'>'+s+'</button>'}).join('')+'</div></div>').join('')+'</div></div></section><section class="panel"><div class="paneltitle"><h2>本月預假概況</h2></div><div class="panelbody">'+state.staff.map(q=>'<div style="padding:9px 0;border-bottom:1px solid #edf2f2"><b>'+esc(q.name)+'</b>　<span class="subtle">'+(m().leaves[q.id]?.length||0)+' 診預假・'+supportCount(q)+' 診可支援</span></div>').join('')+'</div></section>'}
function config(){let c=m().config;return head('排班規則','設定本月的診別人力需求與每日上限。兩組獨立排班，早午診均開診時須為同一批人員；假日必須跟診與藥助、櫃一與櫃二互換；同日連續診次不得擔任同職位；一般排班隔天不可同診同職位；一般排班最多連續出勤五天，第六天應休息；跨組支援與臨時代班不受自訂五天、隔天同診同職位及每日診次上限限制，支援仍計入出勤天數並提示例休風險；同日輪班仍須遵守。','<button class="primary" onclick="saveConfig()">儲存規則</button>')+'<div class="notice">週六、週日及額外假日只有早診與午診，晚診固定休診。假日早午診優先晚診組，也允許已開放的早午診組支援，每診設有藥助，固定跟診／藥助、櫃一／櫃二對調。各職位人數可調整（0 表示不需要）。</div>'+['weekday','weekend'].map((type,i)=>'<section class="panel"><div class="paneltitle"><h2>'+(i?'假日':'平日')+'人力需求</h2></div><div class="tablewrap"><table class="configgrid"><thead><tr><th>診別</th>'+roles.map(r=>'<th>'+r+'</th>').join('')+'</tr></thead><tbody>'+shifts.map((s,j)=>'<tr><td>'+s+'</td>'+roles.map((_,r)=>'<td><input aria-label="'+s+roles[r]+'" type="number" min="0" max="12" id="'+type+'-'+j+'-'+r+'" value="'+(type==='weekend'&&j===2?0:c[type][j][r])+'" '+(type==='weekend'&&j===2?'disabled title="假日晚診固定休診"':'')+'></td>').join('')+'</tr>').join('')+'</tbody></table></div></section>').join('')+'<section class="panel"><div class="paneltitle"><h2>其他限制</h2></div><div class="panelbody"><div class="formrow"><div class="field"><label>一般排班每日最多診次（不含支援／代班）</label><select id="daily">'+[1,2,3].map(n=>'<option '+(n===c.daily?'selected':'')+'>'+n+'</option>').join('')+'</select></div><div class="field"><label>額外假日日期（例：1, 15）</label><input id="holidays" value="'+c.holidays.join(', ')+'" placeholder="輸入日期，以逗號分隔"></div></div><div class="field"><label>個別休診（點選停診的診次）</label><div class="calendarwrap"><div class="calendar">'+week.map(w=>'<div class="dow">'+w+'</div>').join('')+'<div></div>'.repeat(dateList()[0].dow)+dateList().map(d=>'<div class="day"><b>'+d.day+' 日</b><div class="leaveslots">'+shifts.map((s,i)=>'<button data-closed="'+d.day+'-'+i+'" class="'+(c.closed.includes(d.day+'-'+i)||(d.weekend&&i===2)?'off':'')+'" '+(d.weekend&&i===2?'disabled title="假日晚診固定休診"':'')+'>'+s+'</button>').join('')+'</div></div>').join('')+'</div></div></div></div></section>'}
function saveConfig(silent=false){let c=m().config;for(const t of ['weekday','weekend'])for(let s=0;s<3;s++)for(let r=0;r<4;r++)c[t][s][r]=t==='weekend'&&s===2?0:Math.min(12,Math.max(0,Math.floor(Number($('#'+t+'-'+s+'-'+r).value)||0)));c.daily=Number($('#daily').value);c.holidays=[...new Set($('#holidays').value.split(/[,，\s]+/).map(Number).filter(n=>Number.isInteger(n)&&n>=1&&n<=dateList().length))];save();if(!silent){render();notify('本月規則已儲存，請確認班表或重新排班')}}
function clearLeave(){if(confirm('確定清除此人本月全部預假？')){m().leaves[selectedStaff]=[];persist()}}
function editStaff(id){let p=state.staff.find(p=>p.id===id)||{name:'',roles:[0,1,2],group:'day',shifts:[0,1],min:0,max:0};$('#dialogContent').innerHTML='<h2>'+(id?'編輯工讀生':'新增工讀生')+'</h2><div class="field"><label for="pname">姓名</label><input id="pname" maxlength="40" value="'+esc(p.name)+'"></div><div class="field"><label for="pgroup">工讀生組別</label><select id="pgroup">'+Object.entries(groups).map(([g,label])=>'<option value="'+g+'" '+(g===groupOf(p)?'selected':'')+' '+(g==='unset'?'disabled':'')+'>'+label+'</option>').join('')+'</select></div><div class="field"><label>可負責職位</label><div class="checkgroup">'+roles.map((r,i)=>'<label><input type="checkbox" name="pr" value="'+i+'" '+(p.roles.includes(i)?'checked':'')+'>'+r+'</label>').join('')+'</div></div><div class="field"><label>平日可上診別</label><p class="subtle">假日優先晚診組；早午診組可於每月預假開放支援，無晚診。</p><div class="checkgroup">'+shifts.map((s,i)=>'<label><input type="checkbox" name="ps" value="'+i+'" '+(p.shifts.includes(i)?'checked':'')+'>'+s+'</label>').join('')+'</div></div><div class="field"><label>每月最低診次（0 = 不限制）</label><input id="pmin" type="number" min="0" max="93" value="'+minimumShifts(p)+'"></div><div class="field"><label>每月最多診次（0 = 不限）</label><input id="pmax" type="number" min="0" max="93" value="'+p.max+'"></div><button class="primary" id="saveStaff">儲存</button>';$('#dialog').showModal();function updateShiftOptions(reset=false){let g=$('#pgroup').value;document.querySelectorAll('[name=ps]').forEach(x=>{let valid=groupShifts[g]?.includes(+x.value);x.disabled=!valid;if(!valid)x.checked=false;else if(reset)x.checked=true})}updateShiftOptions();$('#pgroup').onchange=()=>updateShiftOptions(true);$('#saveStaff').onclick=()=>{let g=$('#pgroup').value,name=$('#pname').value.trim(),r=[...document.querySelectorAll('[name=pr]:checked')].map(x=>+x.value),s=[...document.querySelectorAll('[name=ps]:checked')].map(x=>+x.value);if(!name||!r.length||!s.length||g==='unset'){notify('請輸入姓名並選擇至少一種職位與診別');return}let min=Number($('#pmin').value),max=Number($('#pmax').value);if(!Number.isInteger(min)||min<0||min>93||!Number.isInteger(max)||max<0||max>93||(max>0&&min>max)){notify('最低及最高診次須為 0–93 的整數，最低不能超過最高');return}let q={id:id||('s'+Date.now()+Math.random().toString(36).slice(2,5)),name,group:g,roles:r,shifts:s.filter(i=>groupShifts[g].includes(i)),min,max};if(id)state.staff=state.staff.map(p=>p.id===id?q:p);else state.staff.push(q);$('#dialog').close();persist();notify('已儲存工讀生資料')}}
async function editSlot(key){let k=slots().find(k=>k.key===key);if(!k)return;let z=m(),plan;try{const result=await callPlanner('plans',{keys:[key],asSub:false});plan=result[key]}catch(e){return plannerError(e)}let {plans,flags,current,linked}=plan,ct=counts(plans['']),base=counts(),cands=state.staff.filter(p=>plans[p.id]);$('#dialogContent').innerHTML='<h2>'+month+'/'+k.d+' '+shifts[k.s]+'・'+roles[k.r]+'</h2><p>'+(linked?'早午診同一批人員，替換人員會同步調整另一診。假日固定跟診↔藥助、櫃一↔櫃二。':'僅列出符合預假、資格及輪班規則的人員。')+'</p><div class="field"><label>選擇工讀生</label><select id="assignment"><option value="">未安排</option>'+cands.map(p=>'<option value="'+esc(p.id)+'" '+(p.id===current?'selected':'')+'>'+esc(p.name)+(crossShift(p,k.d,k.s)?'（跨組支援）':'')+'（目前 '+ct[p.id].total+' 診・跟診 '+ct[p.id].role[0]+' 次）</option>').join('')+'</select></div>'+(!cands.length?'<div class="notice warn">沒有符合條件的工讀生</div>':'')+'<button class="primary" id="saveSlot">儲存安排</button>';$('#dialog').showModal();$('#saveSlot').onclick=()=>{let id=$('#assignment').value,next=plans[id];if(!next)return;let after=counts(next,roleBoundaries(),flags[id]);if([current,id].filter(Boolean).some(p=>after[p]&&after[p].rolePairs>base[p].rolePairs)){notify('此調整違反職位輪替，請先調整相鄰診次');return}z.schedule=next;z.substitutions=flags[id];z.generated=true;$('#dialog').close();persist();notify(linked?'早午診已同步更新':'已更新班表')}}
let subDay=1,subShift=0,subCache=null;
function substitutionCandidates(k){
 let plan=subCache?.plans[k.key];if(!plan)return {plans:{},flags:{},current:m().schedule[k.key],linked:false,base:counts(),candidates:[]};plan={...plan,base:counts(),ct:counts(plan.plans[''])};let candidates=state.staff.filter(p=>p.id!==plan.current&&plan.plans[p.id]).sort((a,b)=>Number(crossShift(a,k.d,k.s))-Number(crossShift(b,k.d,k.s))||plan.base[a.id].total-plan.base[b.id].total||plan.base[a.id].role[0]-plan.base[b.id].role[0]||a.name.localeCompare(b.name));
 return {...plan,candidates}
}
function substitutionChanges(k,id,plan){let next=plan.plans[id],old=m().schedule;return slots().filter(v=>v.d===k.d&&(old[v.key]||'')!==(next[v.key]||'')).map(v=>({slot:v,old:state.staff.find(p=>p.id===old[v.key])?.name||'未安排',new:state.staff.find(p=>p.id===next[v.key])?.name||'未安排'}))}
function substitutionPage(){
 let dates=dateList();subDay=Math.min(Math.max(1,subDay),dates.length);const day=dates[subDay-1],ks=slots().filter(k=>k.d===subDay&&k.s===subShift),ready=subCache?.stamp===subStamp(),items=ready?ks.map(k=>({k,...substitutionCandidates(k)})):[],people=new Set(items.flatMap(x=>x.candidates.map(p=>p.id))),z=m();
 let absenceRows=Object.entries(z.emergency||{}).flatMap(([id,keys])=>keys.filter(v=>Number(v.split('-')[0])===subDay).map(v=>{let p=state.staff.find(p=>p.id===id);return p?{id,name:p.name,key:v,shift:Number(v.split('-')[1])}:null})).filter(Boolean);
 return head('臨時代班','依日期、診別與職位查詢可代班人員，確認後直接更新班表。','<button data-go="roster">查看整月班表</button>')+
 '<section class="panel"><div class="panelbody"><div class="formrow" style="margin-bottom:0"><div class="field"><label for="subDate">代班日期</label><select id="subDate">'+dates.map(d=>'<option value="'+d.day+'" '+(d.day===subDay?'selected':'')+'>'+month.slice(5)+'/'+String(d.day).padStart(2,'0')+'（星期'+week[d.dow]+'）'+(d.weekend?' ・假日':'')+'</option>').join('')+'</select></div><div class="field"><label for="subShift">診別</label><select id="subShift">'+shifts.map((s,i)=>'<option value="'+i+'" '+(i===subShift?'selected':'')+'>'+s+'</option>').join('')+'</select></div></div></div></section>'+
 (!ready&&ks.length?'<div class="notice">代班候選名單由私人後端計算，不會在前端執行排班演算法。<button class="primary" onclick="loadSubPlans()">查詢可代班人員</button></div>':'')+
 (ready?'<div class="metrics substitute-metrics">'+metric('可代班人員',people.size,'人')+metric('本診職位',ks.length,'個')+metric('無人可代班',items.filter(x=>!x.candidates.length).length,'個',items.some(x=>!x.candidates.length))+'</div>':'')+
 '<div class="notice">代班不受自訂連續五天、隔天同診同職位及每日診次上限限制；仍計入連續出勤天數，須確認法定例休；仍須符合預假、資格、每月診次上限與同日輪班規則。未排班並不代表已確認有空，請先聯絡本人。'+(subShift<2&&pairedDay(subDay)?' 早午診須由同一人支援，確認代班會同步兩診。':'')+'</div>'+
 (!ks.length?'<div class="panel emptyview">本診休診，無須安排代班。</div>':items.map(({k,current,candidates,base,linked,plans})=>{let incumbent=state.staff.find(p=>p.id===current),linkedName=linked?shifts[1-k.s]+'同步安排':'';return '<section class="panel substitute-panel"><div class="paneltitle"><div><h2>'+roleLabels[k.r]+'</h2><div class="subtle">原排班：'+esc(incumbent?.name||'未安排')+(linked?' ・'+linkedName:'')+'</div></div><div class="actions"><span class="pill '+(!candidates.length?'bad':'')+'">'+candidates.length+' 人符合</span>'+(current?'<button class="danger" data-absent="'+k.key+'">登記缺席</button>':'')+'</div></div>'+(!candidates.length?'<div class="panelbody"><p>目前沒有符合全部排班限制的候選人。可到每月預假確認是否有其他可支援人員。</p><button style="margin-top:10px" data-go="leave">設定跨組支援</button></div>':'<div class="tablewrap"><table class="sub-table"><thead><tr><th>可代班工讀生</th><th>類型</th><th>代班安排</th><th>目前總診次／跟診</th><th>操作</th></tr></thead><tbody>'+candidates.map(p=>{let assign=slots().filter(v=>v.d===k.d&&plans[p.id][v.key]===p.id&&(v.s===k.s||(linked&&v.s===1-k.s))).map(v=>shifts[v.s]+'・'+roleLabels[v.r]).join('、');return '<tr><td class="staffname"><span class="avatar">'+esc(p.name.slice(-1))+'</span>'+esc(p.name)+'</td><td><span class="tag '+(crossShift(p,k.d,k.s)?'support-tag':'role0')+'">'+(crossShift(p,k.d,k.s)?'跨組支援':'本組代班')+'</span></td><td>'+esc(assign)+'</td><td>'+base[p.id].total+'／'+base[p.id].role[0]+'</td><td><button data-sub-key="'+k.key+'" data-sub-id="'+esc(p.id)+'" class="primary">確認代班</button></td></tr>'}).join('')+'</tbody></table></div>')+'</section>'}).join(''))+
 (absenceRows.length?'<section class="panel"><div class="paneltitle"><h2>本日臨時缺席紀錄</h2></div><div class="tablewrap"><table><thead><tr><th>工讀生</th><th>診別</th><th>操作</th></tr></thead><tbody>'+absenceRows.map(a=>'<tr><td>'+esc(a.name)+'</td><td>'+shifts[a.shift]+'</td><td><button data-clear-absence="'+esc(a.id)+'" data-absence-key="'+esc(a.key)+'">解除缺席</button></td></tr>').join('')+'</tbody></table></div></section>':'')
}
function applySubstitution(k,id){
 if(subCache?.stamp!==subStamp()){notify('資料已變更，請重新查詢代班');render();return;}let z=m(),plan=substitutionCandidates(k),current=plan.current,next=plan.plans[id];if(!next||id===current){notify('候選人已不符合條件，請重新選擇');return}
 if(!id&&!current)return;let affected=substitutionChanges(k,id,plan);if(!affected.length)return;
 let text=affected.map(x=>shifts[x.slot.s]+' '+roleLabels[x.slot.r]+'：'+x.old+' → '+x.new).join('\n');let proposed=counts(next,roleBoundaries(),plan.flags[id]),risk=id?attendanceWarning(proposed[id],k.d):'';if(risk)text+='\n\n注意：'+risk+'。本警告不代表出勤合法。';
 if(!confirm((id?'請確認已聯繫代班人員，並同意下列調整：':'登記原人員臨時缺席，並清空其相關職位：')+'\n'+text))return;
 let after=counts(next,roleBoundaries(),plan.flags[id]);if(affected.some(x=>next[x.slot.key]&&problem(x.slot,next,after))||[current,id].filter(Boolean).some(p=>after[p]?.rolePairs>plan.base[p]?.rolePairs)){notify('調整會違反排班規則，請先確認相鄰診次');return}
 if(current){let list=(z.emergency??={})[current]??=[];const missing=[k.d+'-'+k.s,...(plan.linked?[k.d+'-'+(1-k.s)]:[])];z.emergency[current]=[...new Set([...list,...missing])]}
 z.schedule=next;z.substitutions=plan.flags[id];z.generated=true;persist();notify(id?'代班已確認，班表已更新':'缺席已登記，班表保留缺額')
}
function clearAbsence(id,key){if(!confirm('解除此診臨時缺席？不會自動恢復原班表。'))return;let z=m();if(z.emergency?.[id])z.emergency[id]=z.emergency[id].filter(v=>v!==key);persist();notify('已解除缺席')}
function download(name,content,type){let blob=new Blob([content],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function exportCSV(){let quote=x=>'"'+String(x??'').replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"';let rows=[];for(let w of rosterWeekData()){rows.push(['','月份',...w.map(d=>weekTitle(d))],['','日期',...w.map(d=>d.day)],['診別','職務',...w.map(d=>week[d.dow])]);for(let {si,r} of weekRows(w))rows.push([shifts[si],roleLabels[r],...w.map(d=>d.rows[si].every(c=>!c.length)?'休診':d.rows[si][r].map(c=>(c.name||'未安排')+(c.support?'（支援）':'')).join('、'))]);rows.push([])}download(month+'診所完整月班表.csv','\uFEFF'+rows.map(r=>r.map(quote).join(',')).join('\r\n'),'text/csv;charset=utf-8')}
function backup(){download('診所排班備份.json',JSON.stringify(state,null,2),'application/json')}
$('#importFile').onchange=async e=>{let f=e.target.files[0];e.target.value='';if(!f)return;try{let x=JSON.parse(await f.text());if(!Array.isArray(x.staff)||!x.staff.every(p=>typeof p.id==='string'&&typeof p.name==='string'&&Array.isArray(p.roles)&&Array.isArray(p.shifts)&&Number.isFinite(p.max)&&(p.min==null||(Number.isInteger(p.min)&&p.min>=0&&p.min<=93&&(!p.max||p.min<=p.max))))||!x.months||Object.values(x.months).some(z=>!z.config||!Array.isArray(z.config.weekday)||!Array.isArray(z.config.weekend)||!Array.isArray(z.config.holidays)||!Array.isArray(z.config.closed)||!z.leaves||!z.schedule))throw Error();if(confirm('匯入備份將覆蓋目前所有資料，確定？')){state=x;persist();notify('備份已還原')}}catch{notify('無法讀取此備份檔')}}
function render(){const names={roster:'班表總覽',staff:'工讀生管理',leave:'每月預假',sub:'臨時代班',config:'排班規則'};$('#crumb').textContent=names[tab];document.querySelectorAll('#nav button').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));$('#main').innerHTML=({roster,staff,leave:leavePage,sub:substitutionPage,config}[tab])();if(tab==='sub'){ $('#subDate').onchange=()=>{subDay=Number($('#subDate').value);render()};$('#subShift').onchange=()=>{subShift=Number($('#subShift').value);render()};document.querySelectorAll('[data-sub-key]').forEach(b=>b.onclick=()=>{let k=slots().find(k=>k.key===b.dataset.subKey);if(k)applySubstitution(k,b.dataset.subId)});document.querySelectorAll('[data-absent]').forEach(b=>b.onclick=()=>{let k=slots().find(k=>k.key===b.dataset.absent);if(k)applySubstitution(k,'')});document.querySelectorAll('[data-clear-absence]').forEach(b=>b.onclick=()=>clearAbsence(b.dataset.clearAbsence,b.dataset.absenceKey))}document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>{tab=b.dataset.go;render()});document.querySelectorAll('[data-slot]').forEach(b=>b.onclick=()=>{let key=b.dataset.slot,mo=b.dataset.slotMonth;if(mo&&mo!==month){setMonth(mo)}editSlot(key)});document.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>editStaff(b.dataset.edit));document.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{if(!confirm('確定刪除此工讀生？歷史班表中的該人員也會移除。'))return;let id=b.dataset.del;state.staff=state.staff.filter(p=>p.id!==id);for(const z of Object.values(state.months)){delete z.leaves[id];if(z.emergency)delete z.emergency[id];if(z.substitutions)for(const key of Object.keys(z.substitutions))if(z.substitutions[key]===id)delete z.substitutions[key];if(z.support)delete z.support[id];for(const key in z.schedule)if(z.schedule[key]===id)delete z.schedule[key]}persist()});document.querySelectorAll('[data-support]').forEach(b=>b.onclick=()=>{let [d,s]=b.dataset.support.split('-').map(Number);toggleSupport(selectedStaff,d,s)});document.querySelectorAll('[data-leave]').forEach(b=>b.onclick=()=>{let [d,s]=b.dataset.leave.split('-');let arr=m().leaves[selectedStaff]??=[];let keys=s==='all'?dateAllowedShifts(state.staff.find(p=>p.id===selectedStaff),Number(d)).map(i=>d+'-'+i):[b.dataset.leave];let off=keys.every(k=>arr.includes(k));m().leaves[selectedStaff]=off?arr.filter(k=>!keys.includes(k)):[...new Set([...arr,...keys])];persist()});document.querySelectorAll('[data-closed]').forEach(b=>b.onclick=()=>{saveConfig(true);let key=b.dataset.closed,c=m().config;c.closed=c.closed.includes(key)?c.closed.filter(k=>k!==key):[...c.closed,key];persist()})}
$('#nav').onclick=e=>{let b=e.target.closest('[data-tab]');if(b){if(tab==='config')saveConfig(true);tab=b.dataset.tab;render()}};
function setMonth(v){if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(v))return;if(tab==='config')saveConfig(true);month=v;monthInput.value=month;render()}
monthInput.onchange=()=>setMonth(monthInput.value);function moveMonth(n){let [y,mo]=month.split('-').map(Number);let d=new Date(y,mo-1+n,1);setMonth(d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'))}
// 排班引擎與代班候選計算只在私有後端。金鑰不寫入任何瀏覽器儲存空間。
let apiToken='', backendBusy=false;
function plannerError(e){if(e?.message!=='已取消')notify(e?.message||'後端連線失敗，原有資料未變更')}
function lockUI(on){
  backendBusy=on;
  document.querySelector('aside').inert=on;
  document.querySelector('.workspace').inert=on;
  $('#backendStatus').hidden=!on;
}
function plannerURL(){
  const base=String(window.CLINIC_API_BASE||'').trim();
  if(!base)throw new Error('尚未設定私人後端網址，請先部署 Worker 並修改 api-config.js');
  let u;try{u=new URL(base)}catch{throw new Error('後端網址格式不正確')}
  if(u.username||u.password||u.search||u.hash||!['/',''].includes(u.pathname)||!(u.protocol==='https:'||(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname))))throw new Error('後端網址須為 HTTPS（本機測試可使用 localhost）');
  return u.origin+'/api/roster';
}
function askToken(){
  if(apiToken)return Promise.resolve(apiToken);
  const dia=$('#backendDialog'),field=$('#backendKey');
  field.value='';dia.showModal();field.focus();
  return new Promise((resolve,reject)=>{
    dia.addEventListener('close',()=>{const val=field.value.trim();field.value='';if(dia.returnValue==='authorize'&&val.length>=32){apiToken=val;resolve(val)}else reject(new Error('已取消'));},{once:true});
  });
}
function monthAt(offset){
 let [y,mo]=month.split('-').map(Number), d=new Date(y,mo-1+offset,1);
 return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
}
function plannerPayload(action,extra){
  m();
  const localByAlias=new Map(), aliasByLocal=new Map();
  const staff=state.staff.map((p,i)=>{
    const id='p'+i;localByAlias.set(id,p.id);aliasByLocal.set(p.id,id);
    return {id,group:groupOf(p),roles:p.roles.slice(),shifts:p.shifts.slice(),min:minimumShifts(p),max:Math.max(0,Math.min(93,Math.floor(Number(p.max)||0)))};
  });
  // 只送排班需要的三個月、代號與診次；不傳姓名、其他月份或個人聯絡資料。
  const avail=obj=>Object.fromEntries(Object.entries(obj||{}).filter(([id])=>aliasByLocal.has(id)).map(([id,v])=>[aliasByLocal.get(id),v]));
  const toAlias=obj=>Object.fromEntries(Object.entries(obj||{}).filter(([,id])=>aliasByLocal.has(id)).map(([k,id])=>[k,aliasByLocal.get(id)]));
  const fromAlias=obj=>Object.fromEntries(Object.entries(obj||{}).filter(([,id])=>localByAlias.has(id)).map(([k,id])=>[k,localByAlias.get(id)]));
  const months={};
  for(const key of [monthAt(-1),month,monthAt(1)]){
    const z=state.months[key];if(!z)continue;
    months[key]={config:z.config,leaves:avail(z.leaves),support:avail(z.support),emergency:avail(z.emergency),schedule:toAlias(z.schedule),substitutions:toAlias(z.substitutions),generated:!!z.generated};
  }
  function unpack(data){
    if(action==='generate')return {...data,schedule:fromAlias(data.schedule)};
    const mapPlans=obj=>Object.fromEntries(Object.entries(obj||{}).filter(([id])=>id===''||localByAlias.has(id)).map(([id,v])=>[id===''?'':localByAlias.get(id),fromAlias(v)]));
    return Object.fromEntries(Object.entries(data).map(([key,p])=>[key,{plans:mapPlans(p.plans),flags:mapPlans(p.flags),current:localByAlias.get(p.current),linked:!!p.linked}]));
  }
  return {body:{action,month,state:{staff,months},...extra},unpack};
}
async function callPlanner(action,extra={}){
 if(backendBusy)throw new Error('目前正計算排班，請稍候');
 const endpoint=plannerURL();
 const {body,unpack}=plannerPayload(action,extra),stamp=JSON.stringify(state),activeMonth=month;
 lockUI(true);
 try{
   const token=await askToken(),controller=new AbortController(),timer=setTimeout(()=>controller.abort(),120000);
   let res;
   try{res=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify(body),credentials:'omit',cache:'no-store',redirect:'error',signal:controller.signal});}
   catch(e){throw new Error(e.name==='AbortError'?'後端計算逾時，原班表未變更':'無法連線私人後端，請確認網址及部署設定');}finally{clearTimeout(timer)}
   let result;try{result=await res.json()}catch{throw new Error('後端未正常回傳，可能超過運算限制；原班表未變更')}
   if(res.status===401)apiToken='';
   if(!res.ok||!result.ok)throw new Error(result.error||'排班計算失敗');
   if(month!==activeMonth||JSON.stringify(state)!==stamp)throw new Error('排班資料已變更，請重新操作');
   return unpack(result.data);
 }finally{lockUI(false)}
}
async function generate(){
 if(!state.staff.length){notify('請先新增工讀生');return}
 if(state.staff.some(p=>groupOf(p)==='unset')){notify('請先在工讀生管理設定所有人的早午診／晚診組別');tab='staff';render();return}
 if(m().generated&&!confirm('重新排班將取代本月手動安排，確定繼續？'))return;
 try{
   const result=await callPlanner('generate'),z=m();z.schedule=result.schedule;z.substitutions={};z.generated=true;subCache=null;persist();
   notify(result.deficit?'排班完成，最低診次仍差 '+result.deficit+' 診，請查看班表總覽':'自動輪班完成，請檢查缺額與分配統計');
 }catch(e){plannerError(e)}
}
function subStamp(){return JSON.stringify([month,subDay,subShift,state])}
async function loadSubPlans(){
 const keys=slots().filter(k=>k.d===subDay&&k.s===subShift).map(k=>k.key);
 if(!keys.length)return;
 try{let plans=await callPlanner('plans',{keys,asSub:true});subCache={stamp:subStamp(),plans};render();}catch(e){plannerError(e)}
}
function forgetBackendKey(){apiToken='';subCache=null;if(tab==='sub')render();notify('已清除本次後端驗證')}

$('#prev').onclick=()=>moveMonth(-1);$('#next').onclick=()=>moveMonth(1);render();
