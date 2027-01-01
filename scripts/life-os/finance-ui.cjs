// Run from the repo root with Chrome and Playwright (PW_LIFE may point to its package).
// Render the actual client components with fake data and an in-memory action. No network.
const { chromium } = require(process.env.PW_LIFE || 'playwright'),
  assert = require('node:assert'),
  path = require('path');
const fixture = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import '@/app/globals.css';
import '@fontsource-variable/onest';
import theme from '@/app/life/life-theme.module.css';
import {LifeShell} from '@/components/life/LifeShell';
import {FinanceWorkspace} from '@/components/life/finance/FinanceWorkspace';
import {DebtsWorkspace} from '@/components/life/debts/DebtsWorkspace';
import {orderDebtCards} from '@/lib/life/domain/debts';
import {TaskBrowser} from '@/components/life/tasks/TaskBrowser';
import {Plans} from '@/components/life/Plans';
import {JournalEditor} from '@/components/life/JournalEditor';
import {WeeklyControls} from '@/components/life/WeeklyControls';
import {PersonalWorkspace} from '@/components/life/PersonalWorkspace';
window.saved=[];
window.schedules=[];
const props={ownerId:'local-test',today:'2026-12-29',month:'2026-12',paymentIds:[],funds:[],recurring:[],assets:[],
forecast:{month:'2026-12',starting_balance_minor:0,forecast_end_balance_minor:0,planned_income_minor:0,planned_expense_minor:0,occurrences:[]},
snapshot:{revision:7,body:{purchases:[],journal:[{kind:'repair',id:'b303e582-b439-46bd-bc39-1ad7a3e66615',title:'Ремонт',estimate:15750}]}},
summary:{liquid_minor:500000,income_minor:140000,expense_minor:58000},netWorth:{current:{net_minor:120000}},
accounts:[{id:'card',name:'Готівка',type:'cash',balance_minor:500000,corrections:[]}],
transactions:[{id:'t',account_id:'card',category_id:'food',amount_minor:6500,kind:'expense',occurred_on:'2026-12-26'}],
categories:[{kind:'expense',name:'Погашення боргів',is_system:true,id:'debt'},{kind:'expense',name:'Продукти',id:'food'}],
budget:{lines:[],month:'2026-12',total_planned_minor:0,total_spent_minor:0},
budgetPlan:{items:[{id:'1',title:'Інтернет',date:'2027-01-05',due:30000}],days:14,through:'2027-01-11',nextPaymentDate:'2027-01-05',freeUntilNextMinor:320000,planned:30000,free:320000,liquid:500000,hasAccounts:true,status:'ready'}};
const project={id:'project',name:'Кухня',archived_at:null};
const task={id:'root',title:'Підготувати кошторис',project_id:'project',priority:3,status:'todo',due_date:props.today,notes:null,recurrence_rule:null,scheduled_start:null,scheduled_end:null,remind_at:null};
const tasks=[task,{...task,id:'child',title:'Порівняти ціни',parent_task_id:task.id},{...task,id:'future',title:'Замовити матеріали',due_date:'2027-01-01',parent_task_id:task.id}];
const day={body:{items:[{kind:'dream',id:'d',title:'Власний дім',archived:false,projects:[]},{kind:'goal',id:'g',parent:'d',title:'Нові меблі',archived:false,projects:['project']}],habits:[],widgets:[]},progress:{d:0,g:0},revision:1};
function Schedule(){
  const [value,set]=React.useState({blocks:2,minutes:30,shifts:[],sessions:[]});
  return <WeeklyControls rhythm={value} date={props.today} disabled={false} save={set}/>;
}
const debt={id:'near',counterparty:'Кредит на техніку',direction:'owe',status:'open',principal_minor:700000,remaining_minor:600000,paid_minor:100000,minimum_payment_minor:100000,payment_day:30,start_date:'2026-10-01',due_date:null};
const strategy={debts:[],extra_minor:0,budget_minor:0,first_interest_minor:0};
const repair={...props.snapshot.body.journal[0],area:'car',day:props.today,archived:true,completed:'',due:'',text:''};
const expenseProject='31305e89-277c-496c-aa54-993ea1ed34bd';
day.body.journal=[{...repair,expenseProject:project.id}];
day.expenses={[repair.id]:{amount:65432,day:props.today,voided:false}};
day.projectCosts={project:{spent:65432,remaining:-5432,entries:[repair.id]}};
import {Journal} from '@/components/life/Journal';
import {dayGuide} from '@/lib/life/domain/day-guide';
import {emptyPlan} from '@/lib/life/domain/plan';
const demoDay=props.today;
const demoGuide=dayGuide(emptyPlan,[],demoDay,'Europe/Kyiv',0,new Set(),Date.parse(demoDay+'T07:00:00Z'),null,{free:-555,day:demoDay,overdue:0});
import {NextAction} from '@/components/life/tasks/NextAction';
import {Day} from '@/components/life/Day';
import {areaOverview} from '@/lib/life/domain/area-overview';
const unit={id:'d1',area:'people',kind:'promise',day:demoDay,title:'Повернути книги до бібліотеки',text:'',completed:'',due:demoDay,archived:false};
const mainBoard={...emptyPlan,auto:false,items:day.body.items,phoneWidgets:['shop','money','habits'],journal:[unit,{...unit,id:'d2',area:'car',kind:'repair',title:'Записатися на огляд',due:'2026-01-01'},{...unit,id:'d3',area:'growth',kind:'practice',value:30,due:'',title:'Англійська'}],
visions:[{area:'growth',priority:true}]};
const current={...day,body:mainBoard,shop:{week:[100,300,600,500,300,600,100],total:2500,todayCount:1,count:7},guide:demoGuide,date:demoDay,available:null,completed:1,areaOverview:areaOverview(mainBoard,demoDay,[])};
const contact={...unit,kind:'person',id:'11111111-1111-4111-8111-111111111111',title:'Олена',due:'',facts:{phone:'+380001112233',birthday:'1991-12-29'}};
const promiseRow={...unit,id:'22222222-2222-4222-8222-222222222222',detail:{card:contact.id,project:'',goal:'',phase:'plan',reserve:false,details:'',link:'',outcome:'',result:''}};
const personal={...emptyPlan,auto:false,journal:[contact,promiseRow]};
const screens={
  people:<Journal section="areas" body={personal} revision={2} today={demoDay} initial={{area:'people'}} tasks={[]} projects={[]}/>,
  daily:<Day day={{...current,body:personal,areaOverview:areaOverview(personal,demoDay,[])}} label="Вівторок" count={0} first="" wallet={null} profile="test"/> ,
  ...Object.fromEntries(['health','growth','kitchen','shop','home','car','money','personal'].map(area=>['desk-'+area,<Journal section="areas" body={emptyPlan} revision={1} today={demoDay} initial={{area}} tasks={[]} projects={[]}/>])),
  ...Object.fromEntries(['notes','inbox','search'].map(section=>[section,<Journal section={section} body={mainBoard} revision={2} today={demoDay} initial={{}} tasks={tasks} projects={[project]}/>])),
  areas:<Journal section="areas" body={mainBoard} revision={2} today={demoDay} initial={{}} tasks={[]} projects={[]}/>,
  main:<Day day={current} wallet={{week:[0,0,100,0,0,0,0],accounts:[],owed:0,principal:0,balance:0}} profile="demo" label="Вівторок, 29 грудня" count={3} first="Привезти замовлення"><NextAction tasks={tasks} archived={[]} initialTime={Date.parse(demoDay+'T08:00:00Z')} timezone="Europe/Kyiv" profile="demo" payments={[]} paymentDay={demoDay}/></Day>,
  rest:<Day day={{...current,guide:{...demoGuide,focusId:'rest',slots:[]}}} wallet={null} profile="demo" label="Вівторок, 29 грудня" count={3} first="Привезти замовлення"><NextAction tasks={tasks} archived={[]} initialTime={Date.parse(demoDay+'T08:00:00Z')} timezone="Europe/Kyiv" profile="demo" payments={[]} paymentDay={demoDay}/></Day>,
  assign:<JournalEditor entry={repair} today={props.today} projects={[{id:expenseProject,name:project.name}]}
    busy={false} save={entry=>window.savedEntry=entry} close={()=>{}}/>,
  debts:<DebtsWorkspace today={props.today} accounts={props.accounts} timezone="Europe/Kyiv"
    terms={[
      {debt_id:'near',revision:2,recorded_at:'2026-12-18T08:00:00Z',interest_rate_bps:750,payment_day:30},
      {debt_id:'near',revision:1,recorded_at:'2026-10-01T08:00:00Z',partial_start:true,interest_rate_bps:1000},
      {debt_id:'later',revision:1,recorded_at:'2026-10-01T08:00:00Z',interest_rate_bps:1500},
    ]} debts={orderDebtCards([
    {...debt,id:'later',counterparty:'Розстрочка',payment_day:null},
    {...debt,id:'incoming',counterparty:'Повернення',direction:'owed_to_me',payment_day:29},
    {...debt,interest_rate_bps:750,deadline:{id:'near',date:'2026-12-30',final:false}},
  ])} paymentsByDebt={{near:[{id:'prior',paid_on:'2026-11-30',amount_minor:100000}]}}
    schedulesByDebt={{}} snowball={strategy} avalanche={strategy}/>,
  empty:<FinanceWorkspace {...props} categories={[props.categories[0]]}/>,
  me:<PersonalWorkspace date={props.today} body={day.body} revision={1} habits={false}/>,
  habits:<PersonalWorkspace date={props.today} body={day.body} revision={1} habits/>,
  tasks:<TaskBrowser projects={[project]} tasks={tasks} today={props.today} timezone="Europe/Kyiv" initialTime={Date.parse('2026-12-29T10:00:00Z')} snapshot={props.snapshot}/>,
  plans:<Plans day={day} tasks={[task]} projects={[project]}/>, week:<Schedule/>,
};
createRoot(document.getElementById('root')).render(<div className={theme.root}><LifeShell email="demo@example.invalid" timezone="Europe/Kyiv">{screens[location.pathname.split('/').pop()]??<FinanceWorkspace {...props}/>}</LifeShell></div>);
`;
const mocks =
  `
export function usePathname(){return location.pathname;}
export const previewAdaptiveDay=async()=>({});
export const taskFromEntry=async()=>({});
export function writeProjectPassport(id,passport){window.testPassport=passport;return {}}
export function termsAction(){return {}}
export function useRouter(){return {refresh(){}}}
export default "a";
export const writePlan=async(revision,body)=>{window.testPlan=body; return ''};
export const createRecurringAction=async(_,fd)=>{
  if (window.dropSchedule) {
    window.dropSchedule = false;
    window.retrySchedule = Object.fromEntries(fd);
    throw new Error('Offline');
  }
  window.schedules.push(Object.fromEntries(fd));
  return {ok:true,message:'Регулярний платіж додано'};
};
export const taskFromStep=async()=>({error:'Недоступно у тестовій збірці'});
export const createTransactionAction=async(_,fd)=>{if (window.failOnce) {
    window.failOnce = false;
    window.failed = Object.fromEntries(fd);
    throw new Error('Offline');
  }
  window.saved.push(Object.fromEntries(fd));return {ok:true,message:'Операцію записано'}};
` +
  [
    'addAssetValuation',
    'addFundContribution',
    'archiveAccount',
    'archiveCategory',
    'confirmRecurring',
    'createAccount',
    'createAsset',
    'createCategory',
    'createDebt','createDebtPayment','deleteDebt','deleteDebtPayment',
    'createSinkingFund',
    'deleteAsset',
    'deleteRecurring',
    'deleteSinkingFund',
    'deleteTransaction',
    'upsertBudget',
    'logoutLife',
    'saveBudgetPlan',
    'confirmCrmPayout',
    'reconcileAccountBalance',
    'createTask', 'setTaskStatus', 'createProject', 'updateProject', 'deleteProject', 'createQuickTask',
  ]
    .map((n) => 'export const ' + n + 'Action=()=>({});')
    .join('\n');
(async () => {
  const { build } = await import('vite');
  const res = await build({
    configFile: false,
    logLevel: 'error',
    resolve: { alias: { '@': path.resolve('src') } },
    plugins: [
      {
        name: 'synthetic',
        enforce: 'pre',
        resolveId(id) {
          if (id === 'demo.tsx') return path.resolve(id);
          if (id.startsWith('next/') || id.endsWith('actions')) return '\0stubs';
        },
        load(id) {
          if (id.endsWith('demo.tsx')) return fixture;
          if (id === '\0stubs') return mocks;
        },
      },
    ],
    build: {
      write: false,
      cssCodeSplit: false,
      assetsInlineLimit: 1000000,
      minify: false,
      rollupOptions: { input: 'demo.tsx', output: { format: 'iife', name: 'demo' } },
    },
  });
  const outputs = (Array.isArray(res) ? res[0] : res).output;
  const js = outputs.find((o) => o.type === 'chunk').code,
    css = outputs
      .filter((o) => o.fileName.endsWith('.css'))
      .map((o) => o.source)
      .join('\n');
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    for (const width of [1366, 390, 320, 768, 1024, 1280]) {
      const p = await b.newPage({ viewport: { width, height: width === 1366 ? 768 : 844 } });
      p.setDefaultTimeout(35000);
      const errors = [];
      p.on('pageerror', (e) => errors.push(e.message));
      await p.route('**/*', (r) =>
        r.fulfill({
          status: 200,
          contentType: 'text/html',
          body: '<!doctype html><html lang="uk"><meta charset=utf-8><body><div id=root></div></body></html>',
        }),
      );
      await p.goto('https://example.invalid/life/finance');
      await p.addStyleTag({ content: css });
      await p.addScriptTag({ content: js });
      const loc = (s) => p.locator(s),
        click = (s) => loc(s).first().click();
      const shot = async (n) => {
        await p.evaluate(() => document.fonts.ready);
        if ([390, 1366].includes(width))
          await p.screenshot({ path: require('node:os').tmpdir() + '/life-289-' + width + n + '.png' });
      };
      await loc('main h1').waitFor();
      await shot('overview');
      const boardCards = loc('[data-section-board] > div > *');
      assert.equal(await boardCards.count(),3);
      await boardCards.first().click();
      await loc('nav button[aria-pressed=true]').filter({hasText:'Бюджет'}).waitFor();
      await p.getByRole('button',{name:'Огляд',exact:true}).click();
      assert(await p.evaluate(() => innerWidth >= document.documentElement.scrollWidth));
      await p.getByRole('button', { name: 'Додати витрату', exact: true }).click();
      await loc('main dialog[open]').waitFor();
      assert.equal(await p.evaluate(() => document.activeElement.name), 'amount');
      assert.equal(
        await loc('main dialog button[aria-pressed]').filter({ hasText: 'Погашення боргів' }).count(),
        0,
      );
      assert.equal(
        await loc('main dialog section[aria-label="Категорія витрати"] button[aria-pressed]').count(),
        20,
      );
      await loc('[name="amount"]').fill('85,55');
      await shot('sheet');
      await p.getByRole('button', { name: 'Налаштувати категорії' }).click();
      await p.getByRole('button', { name: 'Закріпити Кава', exact: true }).click();
      await p.getByRole('checkbox', { name: 'Спорт', exact: true }).uncheck();
      await p.getByRole('button', { name: 'Готово' }).click();
      await p.evaluate(() => { window.failOnce = true; });
      await loc('main input[type="search"]').fill('паль');
      await p.getByRole('button', { name: 'Пальне', exact: true }).click();
      await click('main dialog button[type=submit]');
      await p.getByText('Не вдалося підтвердити запис.', { exact: false }).waitFor();
      assert.equal(await loc('[name="amount"]').inputValue(), '85,55');
      await click('main dialog button[type=submit]');
      await loc('main dialog[open]').waitFor({ state: 'hidden' });
      const data = await p.evaluate(() => window.saved);
      assert.equal(data.length, 1);
      assert.deepStrictEqual(data[0], await p.evaluate(() => window.failed));
      assert.equal(data[0].new_category, 'Пальне');
      assert.equal(data[0].amount, '85,55');
      assert(data[0].id && data[0].category_id && data[0].id !== data[0].category_id);
      await p.getByRole('button', { name: 'Додати витрату', exact: true }).click();
      await p.getByRole('button', { name: 'Продукти', exact: true }).click();
      await loc('[name="amount"]').fill('200');
      await p.getByRole('button', {name:'Зберегти як шаблон'}).click();
      await p.waitForFunction(()=>window.testPlan?.purchases?.length===1);
      assert.equal(await p.evaluate(()=>window.testPlan.purchases[0].amount),20000);
      assert.equal(await p.evaluate(()=>window.saved.length),1);
      await click('main dialog button[type=submit]');
      await loc('main dialog[open]').waitFor({ state: 'hidden' });
      const two = await p.evaluate(() => window.saved);
      assert.equal(two.length, 2);
      assert.equal(two[1].category_id, 'food');
      assert(!two[1].new_category);
      assert.notEqual(two[0].id, two[1].id);
      await p.getByRole('button', { name: 'Додати', exact: true }).click();
      await p.getByRole('link', { name: 'Витрата', exact: true }).click();
      await loc('main dialog[open]').waitFor();
      await p.keyboard.press('Escape');
      assert.equal(await p.evaluate(() => window.saved.length), 2);
      const repairId = 'b303e582-b439-46bd-bc39-1ad7a3e66615';
      for (let attempt=0;attempt<2;attempt++) {
        await p.evaluate(id=>{location.hash='entry-'+id;},repairId);
        await p.getByText('Одна витрата для', {exact:false}).waitFor();
        assert.equal(await loc('[name="amount"]').inputValue(),'157,50');
        await loc('[name="amount"]').fill('152,25');
        await p.getByRole('button', { name: 'Продукти', exact: true }).click();
        await click('main dialog button[type=submit]');
        await loc('main dialog[open]').waitFor({state:'hidden'});
        const sent=await p.evaluate(()=>window.saved.at(-1));
        assert.equal(sent.id,repairId);
        assert.equal(sent.amount,'152,25');
        assert.equal(sent.kind,'expense');
      }
      await p.getByRole('button', { name: 'Додати витрату', exact: true }).click();
      assert.equal(await loc('[name="amount"]').inputValue(),'');
      await p.keyboard.press('Escape');
      await p.getByRole('button', { name: 'Налаштувати вкладки' }).click();
      await p.getByLabel('Вкладка 1').selectOption('budget');
      await p.getByRole('button', { name: 'Готово' }).click();
      await p.getByRole('button', { name: 'Змінити порядок' }).click();
      await p.reload();
      await p.addStyleTag({ content: css });
      await p.addScriptTag({ content: js });
      await loc('main nav[aria-label="Розділи фінансів"] button')
        .first()
        .filter({ hasText: 'Бюджет' })
        .waitFor();
      await p.waitForFunction(() => document.querySelector('main section[style]')?.style.order === '2');
      assert(await p.evaluate(() => innerWidth >= document.documentElement.scrollWidth));
      await p.getByRole('button', { name: 'Додати витрату', exact: true }).click();
      const list = loc('main dialog section[aria-label="Категорія витрати"] button[aria-pressed]');
      assert.equal(await list.first().innerText(), 'Кава');
      assert.equal(await list.filter({ hasText: /^Спорт$/ }).count(), 0);
      await loc('main input[type="search"]').fill('спорт');
      assert.equal(await list.filter({ hasText: /^Спорт$/ }).count(), 1);
      async function openScreen(name) {
        await p.goto('https://example.invalid/life/'+name);
        await p.addStyleTag({content:css});
        await p.addScriptTag({content:js});
        await loc('main').waitFor();
      }
      const byName=(name)=>p.getByRole('button',{name,exact:true});
      await loc('main dialog[open] button[aria-label="Закрити"]').click();
      await byName('Рахунки').click();
      await p.getByText('Звірити готівку', {exact:true}).click();
      const actual = p.getByLabel('Фактично на руках');
      await actual.fill('5000');
      await p.getByText('Баланс збігається').waitFor();
      assert.equal(await loc('button[name="confirmed"]').count(),0);
      await actual.fill('5001,25');
      await p.getByText(/Надлишок.*1,25.*Коригування не збільшить дохід/).waitFor();
      await byName('Підтвердити коригування').waitFor();
      await actual.fill('4999,75');
      await p.getByText(/Нестача.*0,25.*Невраховані витрати/).waitFor();
      await byName('Записати нестачу').waitFor();
      await byName('Перевірити операції').click();
      await actual.waitFor({state:'hidden'});
      assert.equal(await p.evaluate(()=>window.saved.length),0);
      await openScreen('empty');
      await byName('Регулярні й прогноз').click();
      const recurring = loc('form:has(select[name="freq"])');
      const category = recurring.locator('select[name="category_id"]');
      const names = () => category.locator('option').allTextContents();
      assert((await names()).includes('Підписки'), 'No expense presets with system category only');
      assert(!(await names()).includes('Погашення боргів'));
      await category.selectOption({label:'Підписки'});
      await recurring.locator('[name="amount"]').fill('99,99');
      await shot('recurring');
      await p.evaluate(()=>{window.dropSchedule = true;});
      await byName('Додати шаблон').click();
      await p.getByText(/Немає підтвердження/).waitFor();
      assert.equal(await recurring.locator('[name="amount"]').inputValue(),'99,99');
      assert.equal(await category.locator('option:checked').innerText(),'Підписки');
      await byName('Додати шаблон').click();
      await p.waitForFunction(()=>window.schedules.length===1);
      const schedule = await p.evaluate(()=>window.schedules[0]);
      assert.deepStrictEqual(schedule, await p.evaluate(()=>window.retrySchedule));
      assert.equal(schedule.new_category,'Підписки');
      assert.equal(await category.inputValue(),'');
      assert.equal(await recurring.locator('[name="amount"]').inputValue(),'');
      assert(schedule.category_id && schedule.id && schedule.id!==schedule.category_id);
      await recurring.locator('[name="kind"]').selectOption('income');
      assert.equal(await category.inputValue(),'');
      assert(!(await names()).includes('Підписки'));
      assert((await names()).includes('Зарплата'));
      await category.selectOption({label:'Своя категорія…'});
      await recurring.getByLabel('Назва категорії').fill('Підробіток');
      await recurring.locator('[name="amount"]').fill('500');
      await byName('Додати шаблон').click();
      await p.waitForFunction(()=>window.schedules.length===2);
      assert.equal(await p.evaluate(()=>window.schedules[1].new_category),'Підробіток');
      assert.equal(await p.evaluate(()=>window.schedules[1].kind),'income');
      assert.equal(await p.evaluate(()=>window.saved.length),0);
      assert(await p.evaluate(()=>innerWidth>=document.documentElement.scrollWidth));
      await openScreen('finance');
      await byName('Регулярні й прогноз').click();
      assert.equal((await names()).filter(n=>n==='Продукти').length,1);
      await category.selectOption({label:'Продукти'});
      await recurring.locator('[name="amount"]').fill('350');
      await byName('Додати шаблон').click();
      await p.waitForFunction(()=>window.schedules.length===1);
      const existing = await p.evaluate(()=>window.schedules[0]);
      assert.equal(existing.category_id,'food');
      assert(!existing.new_category);
      await openScreen('debts');
      const nearest = p.getByRole('region',{name:'Найближчий платіж'});
      await nearest.getByText('30.12.2026').waitFor();
      await shot('debts');
      await nearest.getByRole('link',{name:'Відкрити борг'}).click();
      assert.equal(await loc('main section[id^="debt-"]').first().getAttribute('id'),'debt-near');
      await loc('#debt-near').getByText(/Історія неповна/).waitFor();
      await loc('#debt-later').getByText(/Дату не вказано/).waitFor();
      await loc('#debt-near').getByText('Графік та історія').click();
      await loc('#debt-near').getByText(/Попередні зміни невідомі/).waitFor();
      await loc('#debt-near').getByText(/Поточні умови · №2/).waitFor();
      assert.equal(await loc('#debt-near ol li').count(),2);
      assert(!(await loc('#debt-near ol').innerText()).includes('15%'));
      assert(await p.evaluate(()=>innerWidth>=document.documentElement.scrollWidth));
      await loc('#debt-near').getByText('Сховати деталі').click();
      assert.equal(await loc('input[name="principal"]').isVisible(),false);
      await p.getByText('Додати нову позику',{exact:true}).click();
      await loc('input[name="principal"]').waitFor();
      assert(await p.evaluate(()=>innerWidth>=document.documentElement.scrollWidth));
      await openScreen('tasks');
      await p.getByText('Далі · Порівняти ціни').waitFor();
      assert(await p.evaluate(()=>innerWidth>=document.documentElement.scrollWidth));
      await shot('tasks');
      assert.equal(await boardCards.nth(1).locator(':scope > span').nth(1).innerText(),'2');
      await p.getByLabel('Пошук задач').fill('zzz');
      await boardCards.first().getByText('Немає збігів').waitFor();
      await p.getByLabel('Пошук задач').clear();
      await p.getByText('Підзадачі · 2').click();
      await p.getByText('Замовити матеріали',{exact:true}).waitFor();
      if(width<1024)await byName('Фільтри').click();
      await p.getByLabel('Групувати').selectOption('project');
      await p.getByText('Мої добірки',{exact:true}).click();
      await p.getByLabel('Назва добірки').fill('Перша');
      await byName('Зберегти умови').click();
      await p.waitForFunction(()=>window.testPlan?.collections?.length===1);
      await openScreen('tasks');
      await p.waitForFunction(()=>document.querySelector('[aria-label="Групувати"]').value==='project');
      await openScreen('assign');
      await p.getByLabel('Проєкт витрати').selectOption({label:'Кухня'});
      await byName('Зберегти').click();
      await p.waitForFunction(()=>window.savedEntry?.expenseProject==='31305e89-277c-496c-aa54-993ea1ed34bd');
      await openScreen('plans');
      await boardCards.nth(1).click();
      await loc('button[aria-pressed=true]').filter({hasText:'Цілі'}).waitFor();
      await byName('Дерево').click();
      await byName('Кухня').waitFor();
      await openScreen('plans');
      await byName('Кухня').click();
      await byName('Розгорнути').click();
      await byName('Показати список').click();
      await p.getByText('Понад бюджет · 54,32 ₴').waitFor();
      await p.getByText('Показати витрати · 1').click();
      await p.locator('a[href*="/life/areas?entry="]').filter({hasText:'654,32 ₴'}).waitFor();
      assert(await p.evaluate(()=>innerWidth>=document.documentElement.scrollWidth));
      await shot('plans');
      await p.locator('main summary').filter({hasText:'Інкубатор'}).click();
      await p.getByPlaceholder('Ідея проєкту').fill('Тест інкубатора');
      await byName('Зберегти ідею').click();
      await p.waitForFunction(()=>window.testPlan?.incubator?.ideas[0]?.name==='Тест інкубатора');
      await p.locator('main summary').filter({hasText:'Паспорт проєкту'}).click();
      await p.getByLabel('Бюджет, ₴').fill('250,40');
      await p.locator('main summary').filter({hasText:'Видимі блоки'}).click();
      await p.getByRole('checkbox',{name:'Бюджет',exact:true}).uncheck();
      const criteria=p.locator('fieldset').filter({has:p.locator('legend',{hasText:'Критерії завершення'})}).last();
      await criteria.getByText('Додати пункт').click();
      await p.getByLabel('Критерії завершення, пункт 1').fill('Початковий пункт');
      await byName('Зафіксувати початкові критерії').click();
      await criteria.getByText('Додати пункт').click();
      await p.getByLabel('Критерії завершення, пункт 2').fill('Пізніше');
      await byName('На наступний етап').click();
      await byName('Зберегти паспорт').click();
      await p.waitForFunction(()=>window.testPassport?.later?.length===1);
      const passport=await p.evaluate(()=>window.testPassport);
      assert.deepEqual(passport.hidden,['budget']);
      assert.deepEqual(passport.baseline,['Початковий пункт']);
      assert.equal(passport.budget_minor,25040);
      assert.equal(passport.later[0].title,'Пізніше');
      assert(await p.evaluate(()=>innerWidth>=document.documentElement.scrollWidth));
      await byName('Повернути').click();
      assert.equal(await p.getByLabel('Критерії завершення, пункт 2').inputValue(),'Пізніше');
      const fits=async name=>assert.ok(await p.evaluate(()=>innerWidth>=document.documentElement.scrollWidth),name+" overflow "+width);
      await p.route('**/life-os/town.webp',r=>r.fulfill({path:path.resolve('public/life-os/town.webp'),contentType:'image/webp'}));
      await openScreen("main");
      await p.getByRole('region',{name:"Мої сфери"}).waitFor();
      const dashboard=p.getByRole('region',{name:'Огляд сьогодні'});
      const widgetOrder=await dashboard.locator('[data-widget]').evaluateAll(nodes=>nodes.map(n=>n.dataset.widget));
      assert.deepEqual(widgetOrder,width<768?['shop','money','habits']:['money','shop','goals','debts','habits','discipline']);
      await dashboard.getByText('Дефіцит',{exact:true}).waitFor();
      const quick=dashboard.getByRole('navigation',{name:'Швидкі дії'});
      assert.equal(await quick.getByRole('link',{name:'Думка'}).getAttribute('href'),'/life/inbox?add=thought');
      await quick.getByRole('button',{name:'Рахунок',exact:true}).waitFor();
      await fits("main");await shot('home');
      await byName("Показати всі сфери · 9").click();
      assert.equal(await p.getByRole("region",{name:"Мої сфери"}).locator("article").count(),9);
      await fits("expanded");await byName('Сценарій і правила дня').click();
      await p.getByText('Змінити навантаження',{exact:true}).click();await fits("controls");
      await openScreen("rest");await p.getByText('Переглянути справи за бажанням').waitFor();
      assert.equal(await p.getByRole("region",{name:"Мої сфери"}).isVisible(),false);
      await openScreen('people');
      const todayBox=p.getByRole('region',{name:'Домовленості на сьогодні'});
      await todayBox.getByText('День народження · Олена').waitFor();
      await p.getByRole('searchbox',{name:'Пошук · Люди'}).fill('11122');
      await shot('people');
      await p.getByRole('button',{name:/Олена.*380/}).click();
      await p.locator('a[href="tel:+380001112233"]').waitFor();
      await byName('Дати обіцянку').click();
      await p.getByLabel('Що я обіцяв?').fill('Повернути інструмент');
      await p.getByLabel('Виконати до').fill('2026-12-30');
      await byName('Зберегти').click();
      await p.waitForFunction(()=>window.testPlan?.journal[0]?.title==='Повернути інструмент');
      assert.equal(await p.evaluate(()=>window.testPlan.journal[0].detail.card),'11111111-1111-4111-8111-111111111111');
      await openScreen('people');
      await byName('Додати людину').click();
      await p.getByLabel('Ім’я та прізвище').fill('Софія');
      await p.getByLabel('Телефон',{exact:true}).fill('+380002223344');
      await p.getByLabel('Нагадати зв’язатися').fill('2027-01-05');
      assert.equal(await p.locator('select:visible').count(),0);
      await fits('person');await shot('profile');
      await byName('Зберегти').click();
      await p.waitForFunction(()=>window.testPlan?.journal[0]?.facts?.remind==='2027-01-05');
      await openScreen('daily');
      await todayBox.getByRole('button',{name:/Виконати Олена/}).click();
      await p.waitForFunction(()=>window.testPlan?.journal[1].completed==='2026-12-29');
      await openScreen('desk-health');
      await byName('Оцінити енергію').click();
      await byName('4').click();await byName('Зберегти').click();
      await p.waitForFunction(()=>window.testPlan?.journal[0]?.value===4);
      for (const scope of ['shop','personal','money','kitchen','home','car','growth']) {
        await openScreen('desk-'+scope);
        await loc('main h1').waitFor();await fits(scope);
      }
      await openScreen("areas");const board=p.getByRole("region",{name:"Мої сфери"});await board.waitFor();
      assert.equal(await board.locator('article').count(),9);await fits("areas");
      await shot('areas');
      assert.equal(await board.locator('article').first().getByRole('link').last().getAttribute("href"),"/life/areas?area=car&entry=d2");
      await board.getByRole('button',{name:"Пріоритети"}).click();assert.equal(await board.locator('article').count(),1);
      await board.getByRole('button',{name:/До сьогодні/}).click();assert.equal(await board.locator('article').count(),2);
      await byName('Відкриті справи · 2').click();await fits('queue');
      assert.ok(await p.locator("#journal-list").getByText('Записатися на огляд',{exact:true}).isVisible());
      await byName('Усі записи').click();await board.getByRole('button',{name:"Практика"}).click();
      await fits('editor');await p.getByRole('button',{name:'Зберегти',exact:true}).waitFor();
      console.log('home / rest / filters / all areas / quick editor OK',width);
      await openScreen('week');
      await byName('Важка зміна').click();
      await byName('Скасувати позначку').click();
      await byName('Тиждень · 0/2 по 30 хв').click();
      await byName('Блок виконано').click();
      await byName('Тиждень · 1/2 по 30 хв').waitFor();
      await byName('Скасувати один блок').click();
      await byName('Тиждень · 0/2 по 30 хв').waitFor();
      for(const view of ['notes','inbox','search']) {
        await openScreen(view);
        await boardCards.last().waitFor();
        assert.equal(await boardCards.count(),3);
        assert(await p.evaluate(()=>innerWidth>=document.documentElement.scrollWidth),view);
      }
      await openScreen('me');
      await byName('Здоров’я').click();
      await p.getByLabel('Пріоритет зараз').check();
      await p.getByLabel('Через рік').fill('Регулярні прогулянки');
      await byName('Зберегти бачення').click();
      await p.waitForFunction(()=>window.testPlan?.visions?.[0].area==='health');
      await p.getByRole('link',{name:'Власний дім',exact:true}).waitFor();
      assert(await p.evaluate(()=>innerWidth>=document.documentElement.scrollWidth));
      await openScreen('habits');
      await byName('Дім').click();
      await p.getByLabel('Нова звичка').fill('Полити квіти');
      await byName('Додати · Дім').click();
      await p.waitForFunction(()=>window.testPlan?.habits?.[0].area==='home');
      if(width<768){
        await byName('Більше').click();
        await p.getByText('Нижня панель',{exact:true}).click();
        await p.getByLabel('Кнопка 1').selectOption('finance');
        assert.equal(await p.getByLabel('Кнопка 4').inputValue(),'today');
        await p.getByLabel('Кнопка 5').selectOption('plans');
        await p.keyboard.press('Escape');
        await byName('Більше').click();
        await p.getByText('Нижня панель',{exact:true}).waitFor();
        await byName('Початковий порядок').click();
      }
      assert.deepStrictEqual(errors, []);
      console.log('PASS', width);
      await p.close();
    }
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.log(e.stack.substring(0, 800));
  process.exitCode = 1;
});
