// Public routes use one source of truth for building HTML and the sitemap.
const pages = [
  {
    path:'/expense-tracker-india', title:'Free expense tracker for India', short:'Expense tracker for India', color:'lav',
    description:'Track everyday expenses in Indian rupees across UPI, cash and cards. Organize wallets, categories and monthly reports with ExpenseHub.',
    intro:'A clear picture of your spending, in rupees. Record everyday purchases, income and wallet transfers without connecting your bank account.',
    sections:[
      ['Start with the money you have','Create wallets for cash, bank accounts or other balances you want to track. Enter each opening balance once. Record new income and expenses against the appropriate wallet; the combined balance includes opening balances and recorded activity.'],
      ['See where your money goes','Group spending into categories such as groceries, travel, rent and entertainment. Filter transactions by category or payment method, then compare monthly totals in Reports. A transfer between your own wallets is not an expense.'],
      ['Example: a day of spending','Suppose you spend ₹120 on travel, ₹240 on lunch and ₹650 on groceries. Record three expenses with their actual payment methods. Your daily spending totals ₹1,010; if ₹500 was moved from your bank to a cash wallet, keep that transfer separate.'],
      ['Keep your own records','ExpenseHub uses manual entries and works in INR. It does not read bank accounts, UPI messages or SMS. Your records are stored on the device by default, with no sign-in required in guest mode, and you can export CSV or a JSON backup.'],
    ],
    faq:[['Does it connect to my bank?','No. ExpenseHub records what you enter or import from its supported CSV format.'],['Can I use it on a phone?','Yes, use guest mode in a supported mobile browser without signing in. After the guest app is cached, it can reopen offline. The signed-in workspace still requires an online session check.']],
    related:['/upi-expense-tracker','/monthly-budget-planner','/personal-finance-tracker']
  },
  {
    path:'/monthly-budget-planner', title:'Monthly budget planner', short:'Monthly budget planner', color:'mint',
    description:'Plan a monthly budget in rupees with a free calculator. Compare income, essential costs, other spending and planned savings.',
    intro:'Plan your month before it starts. Enter your expected income, fixed and variable costs, and savings allocation to see what remains.',
    tool:'budget',
    sections:[
      ['Make a realistic monthly plan','Use take-home income rather than your gross salary. Include rent, fees, utilities, groceries, travel and any other recurring commitments; allow for irregular costs rather than assuming every month looks the same.'],
      ['How the calculation works','The planner subtracts essential costs, other spending and planned savings from monthly income. A negative result means the entered plan exceeds income. It is an arithmetic estimate, not a recommended spending or saving ratio.'],
      ['Example monthly plan','With ₹25,000 income, ₹12,000 essential costs, ₹5,000 other spending and ₹3,000 allocated to savings, the plan leaves ₹5,000 unallocated. You can revise the estimates when actual costs are known.'],
      ['Turn a plan into tracked budgets','In ExpenseHub, choose the month in Budgets, then set a spending limit for individual categories. Record transactions as they happen to see category progress and remaining amounts. The calculator itself neither saves a budget nor moves money.']
    ],
    faq:[['Do I need an account for the calculator?','No. Use this calculator without signing in; your inputs are neither saved nor submitted.'],['How do I budget for irregular income?','Use an amount based on income you actually expect to receive, and update your plan as cash arrives. Keep uncertain income separate from confirmed amounts.']],
    related:['/expense-tracker-india','/savings-goal-calculator','/student-expense-tracker']
  },
  {
    path:'/personal-finance-tracker', title:'Personal finance tracker', short:'Personal finance tracker', color:'lav',
    description:'Organize income, expenses, wallets, budgets and savings goals in one personal finance workspace, without linking a bank.',
    intro:'Keep a record of your everyday money in one place. Understand monthly cash flow and make sense of spending across wallets.',
    sections:[
      ['Cash flow versus wallet balance','Monthly cash flow is recorded income minus recorded expenses for the selected month. Wallet balances also include opening balances and activity from earlier months. They answer different questions: what happened this month, and what remains in your recorded wallets.'],
      ['Make categories and payment methods useful','Restaurants and groceries describe why you spent money, whereas UPI and cash describe how you paid. Keeping both helps you spot spending patterns without confusing accounts or categories.'],
      ['Plan and review regularly','Use Plans for savings goals and recurring schedules, Budgets for category limits, and Reports for monthly comparisons. Reconcile entries with statements you already have access to and correct any mistakes in your records.'],
      ['Choose how your records are stored','Guest mode requires no sign-in. Financial records are stored in your browser by default, with optional manual cloud sync for the main signed-in workspace. Additional workspaces stay on the device. Back up local records regularly; device storage is not application-encrypted, and clearing site data can erase records.']
    ],
    faq:[['Is this investment advice or a bank?','No. It is a personal record-keeping application, not a bank, payment service or investment service.'],['Will a wallet transfer change my income?','No. A transfer between wallets changes their individual recorded balances but not combined income or spending.']],
    related:['/monthly-budget-planner','/savings-goal-calculator','/subscription-tracker']
  },
  {
    path:'/upi-expense-tracker', title:'UPI expense tracker', short:'UPI expense tracker', color:'pink',
    description:'Track manually recorded UPI expenses alongside cash and card purchases. Review payment-method totals without sharing bank credentials.',
    intro:'Small UPI payments add up. Record your transfers and purchases accurately alongside other payment methods, without granting access to your UPI account.',
    sections:[
      ['Record a UPI purchase','In Transactions, add an expense, enter its amount and date, choose the relevant expense category and select UPI as the payment method. Assign the wallet from which you paid. You never need a UPI PIN.'],
      ['Separate purchases and own-account transfers','A ₹300 payment for groceries is spending. Moving ₹300 from one of your own recorded accounts to another is a wallet transfer. Record the movement once, rather than as both income and expense.'],
      ['Review the totals','In Reports, switch to the relevant month and check the payment-method breakdown for UPI. Category reports show why you spent the money. A UPI total only represents the entries you recorded, not a live account balance.'],
      ['Avoid sharing payment secrets','Do not include PINs, OTPs, full bank-account numbers, card details or other people’s payment details in notes or descriptions. ExpenseHub does not read bank statements automatically, send payments or verify UPI transactions.']
    ],
    faq:[['Can it automatically import PhonePe, Google Pay or Paytm transactions?','No. UPI tracking is based on manual entries or supported ExpenseHub CSV imports; there is no connection to those apps.'],['Can I see cash and UPI in one report?','Yes. Select payment methods on your entries and review their separate totals in Reports.']],
    related:['/expense-tracker-india','/personal-finance-tracker','/student-expense-tracker']
  },
  {
    path:'/savings-goal-calculator', title:'Savings goal calculator', short:'Savings goal calculator', color:'mint',
    description:'Calculate how much to set aside each month for a target amount in rupees, based on savings you already have and months remaining.',
    intro:'Turn a savings target into a simple monthly number. Enter the target, amount already saved and how many months you have left.',
    tool:'savings',
    sections:[
      ['How to calculate the monthly amount','Subtract the amount already saved from your target, then divide the remaining amount by the number of months. The calculator rounds the result up to the nearest paisa; a completed target returns zero.'],
      ['Example: saving for a laptop','For an illustrated target of ₹36,000, with ₹6,000 already saved and 10 months remaining, the gap is ₹30,000. That works out to ₹3,000 per month, before any interest, fees or price changes.'],
      ['Keep your target up to date','If the purchase price changes, or a planned contribution is missed, recalculate using the amount you have actually set aside and the time remaining. This calculator assumes no investment returns or interest.'],
      ['Track a goal in ExpenseHub','Create a savings goal in Plans with a name, target and current progress. Update progress manually. The goal does not transfer funds or change your wallet balance.']
    ],
    faq:[['What happens if I have saved more than my target?','The remaining amount and monthly amount both show zero.'],['Does this predict investment growth?','No. It is a simple cash savings calculation, excluding investment returns, interest, taxes and inflation.']],
    related:['/monthly-budget-planner','/personal-finance-tracker','/student-expense-tracker']
  },
  {
    path:'/subscription-tracker', title:'Subscription tracker', short:'Subscription tracker', color:'pink',
    description:'Estimate the yearly and monthly cost of subscriptions and track recurring bills with ExpenseHub’s manual recurring schedules.',
    intro:'Know what your recurring services cost over a full year. Estimate monthly and annual charges, then keep a list of the bills you expect.',
    tool:'subscriptions',
    sections:[
      ['Convert recurring charges to a comparable total','Add the monthly fees together, multiply by twelve and include annually billed fees. Divide the yearly total by twelve to estimate the average monthly cost. This average is not the exact charge you will receive each month.'],
      ['Example: streaming and cloud storage','If monthly subscriptions add up to ₹500 and an annual service costs ₹1,200, the estimated yearly total is ₹7,200, or ₹600 per month on average. Include applicable fees in the amounts you enter.'],
      ['Record renewals when you pay','Add recurring schedules under Plans to track due items. Create a transaction when you actually pay a bill. A planned item is not automatically debited or added to your recorded expenses.'],
      ['Check renewal details','Note the renewal date, billing frequency and amount. If a service changes price or you cancel it, update or remove the schedule to avoid planning from stale information. ExpenseHub does not cancel subscriptions or send automatic renewal notifications.']
    ],
    faq:[['Does this cancel subscriptions automatically?','No. It helps you organize expenses; changes to subscriptions must be made with the service provider.'],['Is automatic bank tracking available?','No. Recurring expenses and schedules are entered manually.']],
    related:['/monthly-budget-planner','/personal-finance-tracker','/expense-tracker-india']
  },
  {
    path:'/student-expense-tracker', title:'Student expense tracker', short:'Student expense tracker', color:'lav',
    description:'Track student expenses in rupees, from commuting and meals to college supplies and subscriptions. Plan your available monthly money.',
    intro:'A simple way for adult college students to understand everyday spending, track an allowance or part-time income and plan for upcoming costs.',
    sections:[
      ['Start with the money available this month','Record the allowance or income you actually receive. If you already have money set aside, enter it as an opening balance in the appropriate wallet rather than counting it again as new income.'],
      ['Build categories around college life','Track travel, food, books, course supplies and entertainment using the relevant available category. Use notes to distinguish college-related purchases if useful, without entering sensitive student information.'],
      ['Example: a weekly spending review','Imagine five days of ₹60 travel and ₹100 food, plus ₹200 for supplies. The total is ₹1,000. Recording each item makes the week easier to compare with what you planned to spend.'],
      ['Set a target and review','Use a monthly budget for costs you want to monitor and a manual savings goal for a future purchase. Review expenses at the end of the week, adjust your plan and export a backup. ExpenseHub is intended for adults.']
    ],
    faq:[['Can I track cash and allowance together?','Yes. Record income and expenses in wallets and use payment-method labels to distinguish cash and digital payments.'],['Is it necessary to share my bank details?','No. You do not need to connect a bank, share a PIN or upload identity documents.']],
    related:['/monthly-budget-planner','/upi-expense-tracker','/savings-goal-calculator']
  }
];
export const PUBLIC_GUIDES=pages;
export const GUIDE_PATHS=Object.freeze(pages.map(p=>p.path));
export const INDEXABLE_PATHS=Object.freeze(['/welcome',...GUIDE_PATHS,'/privacy','/terms']);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const logo='<a class="brand" href="/welcome"><img class="brand-mark" src="/icon.png" width="42" height="42" alt="">Expense<span>Hub</span><i>.</i></a>';
const linkCards=paths=>paths.map(path=>{const p=pages.find(g=>g.path===path);return '<a class="panel guide-card" href="'+p.path+'"><h3>'+esc(p.short)+'</h3><p>'+esc(p.description)+'</p><span class="guide-arrow" aria-hidden="true">Explore →</span></a>'}).join('');
export const guideDirectory=()=>{
 const tools=[['/monthly-budget-planner','Monthly budget planner','Balance income, expenses and planned savings.','lav'],['/savings-goal-calculator','Savings goal calculator','Find the monthly amount for your next target.','mint'],['/subscription-tracker','Subscription calculator','Estimate monthly and annual recurring costs.','pink']];
 const guides=pages.filter(p=>!p.tool);
 return '<section class="guide-directory" id="tools"><div class="guide-section-head"><h2>Tools for everyday money</h2><p>Try a calculation without opening an account.</p></div><div class="quick-tools">'+tools.map(([path,title,desc,color])=>'<a class="tool-card '+color+'" href="'+path+'"><h3>'+esc(title)+'</h3><p>'+esc(desc)+'</p><span>Calculate →</span></a>').join('')+'</div><div class="reading-links"><h3>Learn about expense tracking</h3><ul>'+guides.map(p=>'<li><a href="'+p.path+'">'+esc(p.short)+' <span aria-hidden="true">→</span></a></li>').join('')+'</ul></div></section>';
};
const input=(id,name,max=100000000,step='0.01')=>'<label class="form-label" for="'+id+'">'+esc(name)+'<input id="'+id+'" class="field" type="number" inputmode="'+(step==='1'?'numeric':'decimal')+'" min="'+(step==='1'?1:0)+'" max="'+max+'" step="'+step+'" placeholder="0" autocomplete="off"></label>';
const fields={
 budget: [input('income','Monthly income (₹)'),input('essentials','Essential costs (₹)'),input('other','Other spending (₹)'),input('savings','Planned savings (₹)')],
 savings: [input('target','Target amount (₹)'),input('saved','Already saved (₹)'),input('months','Months remaining',1200,'1')],
 subscriptions: [input('monthly','Total monthly subscriptions (₹)'),input('annual','Total annual subscriptions (₹)')]
};
const tool=(type)=>'<section class="panel guide-tool" aria-labelledby="tool-title"><h2 id="tool-title">'+({budget:'Calculate your monthly budget',savings:'Calculate your monthly savings amount',subscriptions:'Estimate subscription costs'}[type])+'</h2><p>Enter amounts in rupees. No sign-in needed; inputs are not sent or saved.</p><div data-calculator="'+type+'"><div class="guide-fields">'+fields[type].join('')+'</div><div class="actions"><button type="button" class="primary" data-calculate>Calculate</button><button type="button" class="secondary" data-reset>Reset</button></div><div class="guide-result" data-result role="status" aria-live="polite">Enter your amounts to calculate.</div></div><noscript><p>Enable JavaScript to use this calculator, or follow the formula below.</p></noscript></section>';
export function renderGuide(p){
 const title=esc(p.title+' | ExpenseHub'),description=esc(p.description);
 return '<!doctype html><html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#f9f7f6"><title>'+title+'</title><meta name="description" content="'+description+'"><!--CANONICAL--><meta property="og:type" content="website"><meta property="og:site_name" content="ExpenseHub"><meta property="og:title" content="'+title+'"><meta property="og:description" content="'+description+'"><meta name="twitter:card" content="summary"><link rel="icon" href="/icon.png"><link rel="stylesheet" href="/style.css">'+(p.tool?'<script type="module" src="/public-tools.js"></script>':'')+'</head><body class="guide-page"><header class="header"><div class="nav-wrap">'+logo+'<div class="nav-actions"><a class="secondary landing-link" href="/welcome#tools">All tools</a><a class="primary landing-link" href="/guest/">Get started</a></div></div></header><main class="guide-main"><nav class="guide-breadcrumb" aria-label="Breadcrumb"><a href="/welcome">Home</a><span aria-hidden="true">/</span><a href="/welcome#tools">Tools and guides</a></nav><section class="guide-hero '+p.color+'"><h1>'+esc(p.title)+'</h1><p>'+esc(p.intro)+'</p>'+(p.tool?'':'<a class="primary landing-link" href="/guest/">Start tracking</a>')+'</section><div class="guide-layout"><article class="guide-article">'+(p.tool?tool(p.tool):'')+p.sections.map(([h,body])=>'<section class="panel guide-copy"><h2>'+esc(h)+'</h2><p>'+esc(body)+'</p></section>').join('')+'<section class="panel guide-copy"><h2>Frequently asked questions</h2>'+p.faq.map(([q,a])=>'<details><summary>'+esc(q)+'</summary><p>'+esc(a)+'</p></details>').join('')+'</section></article><aside class="guide-aside"><div class="panel guide-cta"><h2>Make tracking a habit</h2><p>Use guest mode for income, expenses, wallets and plans, with optional sign-in.</p><a class="primary landing-link" href="/guest/">Open ExpenseHub</a><a href="/privacy">How we store records</a></div><h2>Related tools and guides</h2>'+linkCards(p.related)+'</aside></div></main><footer><div>'+logo+'</div><span class="footer-links"><a href="/welcome#tools">All tools</a><a href="/privacy">Privacy policy</a><a href="/terms">Terms of service</a><span>© 2026 ExpenseHub · Nikki Pandey</span></span></footer></body></html>';
}
