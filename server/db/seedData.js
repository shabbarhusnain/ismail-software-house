export const defaultServices = [
  {
    id: 'svc-web-development',
    slug: 'web-development',
    name: 'Web Development',
    summary: 'Fast, accessible, mobile-friendly websites built for local businesses and growing teams.',
    body: 'We design and build websites that load quickly on mobile data, explain your offer clearly, and make it easy for customers to reach you.\n\nEvery site is responsive, SEO-ready, and handed over cleanly so you can own and grow it with confidence.',
    deliverables: ['Discovery & structure', 'Responsive development', 'SEO & performance setup', 'Launch & handover'],
    techTags: ['React', 'TypeScript', 'PostgreSQL'],
    timelineRange: 'Typical timeline confirmed after discovery',
  },
  {
    id: 'svc-web-apps-saas',
    slug: 'web-apps-saas',
    name: 'Web Apps & SaaS',
    summary: 'Secure web applications that turn complex workflows into simple, dependable tools.',
    body: 'From customer booking tools to full multi-user business platforms, we build reliable web apps with clean architecture, strong security, and room to evolve.\n\nScope, milestones, and hosting choices are agreed in plain language before development starts.',
    deliverables: ['Product planning', 'UI/UX design', 'Full-stack build', 'Deployment & handover'],
    techTags: ['React', 'Node.js', 'PostgreSQL'],
    timelineRange: 'Typical timeline confirmed after discovery',
  },
  {
    id: 'svc-mobile-apps',
    slug: 'mobile-apps',
    name: 'Mobile Apps',
    summary: 'Focused mobile experiences for customers, field staff, and distributed teams.',
    body: 'We build practical cross-platform mobile apps designed around real phone usage, slow connections, and clear navigation.\n\nYou get regular working builds during development so you can test early and often.',
    deliverables: ['Discovery & flows', 'Cross-platform build', 'Testing on real devices', 'Release support'],
    techTags: ['React Native', 'TypeScript'],
    timelineRange: 'Typical timeline confirmed after discovery',
  },
  {
    id: 'svc-backend-apis',
    slug: 'backend-apis',
    name: 'Backend & APIs',
    summary: 'Reliable server foundations, integrations, and databases built for everyday operations.',
    body: 'We design structured APIs, database schemas, and third-party integrations with clear validation, rate limiting, and backups.\n\nEverything is documented so future changes stay straightforward and safe.',
    deliverables: ['System architecture', 'API development', 'Database design', 'Security hardening'],
    techTags: ['Node.js', 'Express', 'PostgreSQL'],
    timelineRange: 'Typical timeline confirmed after discovery',
  },
  {
    id: 'svc-custom-software',
    slug: 'custom-software',
    name: 'Custom Software & Internal Tools',
    summary: 'Purpose-built operations software that replaces messy spreadsheets and repetitive manual work.',
    body: 'Whether you run a shop, school, clinic, or service team, we build practical internal systems tailored to how your team actually works.\n\nWe focus on simplicity, speed, and dependable data handling.',
    deliverables: ['Workflow discovery', 'System design', 'Development & testing', 'Staff walkthrough'],
    techTags: ['React', 'Node.js', 'PostgreSQL'],
    timelineRange: 'Typical timeline confirmed after discovery',
  },
  {
    id: 'svc-ui-ux-design',
    slug: 'ui-ux-design',
    name: 'UI/UX Design',
    summary: 'Clear, accessible interfaces grounded in usability and real visitor needs.',
    body: 'Good design removes confusion. We plan page layouts, navigation, and responsive components so visitors can complete tasks quickly on phone or desktop.\n\nDeliverables include clean, practical layouts ready for development.',
    deliverables: ['User flows', 'Wireframes', 'Responsive UI design', 'Component system'],
    techTags: ['Design systems', 'Accessibility'],
    timelineRange: 'Typical timeline confirmed after discovery',
  },
  {
    id: 'svc-maintenance-support',
    slug: 'maintenance-support',
    name: 'Maintenance & Support',
    summary: 'Ongoing updates, bug fixes, monitoring, and practical technical support after launch.',
    body: 'Software needs care after it goes live. We help keep dependencies updated, fix issues quickly, and make small improvements as your business changes.\n\nAvailable on a simple monthly plan or as needed.',
    deliverables: ['Dependency updates', 'Bug fixes', 'Uptime & backup checks', 'Small improvements'],
    techTags: ['Monitoring', 'Security updates'],
    timelineRange: 'Ongoing monthly or ad-hoc',
  },
  {
    id: 'svc-technical-consulting',
    slug: 'technical-consulting',
    name: 'Technical Consulting',
    summary: 'Honest technical direction for architecture, modernization, and project planning.',
    body: 'Before spending time or money on a build, get clear advice on scope, technology choices, hosting costs, and practical trade-offs.\n\nWe explain options in plain English without unnecessary jargon.',
    deliverables: ['Technical review', 'Architecture advice', 'Hosting & cost plan', 'Recommended next steps'],
    techTags: ['Strategy', 'Architecture'],
    timelineRange: 'Single session or short advisory',
  },
]

export const defaultPlans = [
  {
    id: 'plan-fixed-project',
    name: 'Fixed project',
    description: 'A defined scope, written timeline, and clear cost for a specific website or software deliverable.',
    priceFromPKR: 150000,
    priceFromUSD: 600,
    features: ['Written scope & deliverables', 'Milestone check-ins', 'Responsive & SEO-ready build', 'Launch & handover support'],
  },
  {
    id: 'plan-monthly-retainer',
    name: 'Monthly retainer',
    description: 'Steady ongoing delivery for products that need regular features, fixes, and improvements.',
    priceFromPKR: 75000,
    priceFromUSD: 300,
    features: ['Reserved monthly capacity', 'Priority bug fixes', 'Direct communication', 'Clear progress summary'],
  },
  {
    id: 'plan-maintenance',
    name: 'Maintenance plan',
    description: 'Dependable care to keep your website or application updated, secure, and running smoothly.',
    priceFromPKR: 25000,
    priceFromUSD: 100,
    features: ['Security & dependency updates', 'Routine health checks', 'Backup verification', 'Issue response'],
  },
]

export const defaultFaqs = [
  {
    id: 'faq-home-1',
    question: 'How do projects start?',
    answer: 'Every engagement begins with a free discovery consultation. Afterward, you receive a clear written proposal covering scope, timeline, and cost before any work begins.',
    scope: 'home',
  },
  {
    id: 'faq-home-2',
    question: 'How will I stay updated during the project?',
    answer: 'You get regular updates directly from the person building your product, with working previews as each milestone comes together.',
    scope: 'home',
  },
  {
    id: 'faq-home-3',
    question: 'Can the scope change once work starts?',
    answer: 'Yes. If your needs change, we write down the impact on timeline and cost first so you can decide before any extra work is done.',
    scope: 'home',
  },
  {
    id: 'faq-booking-1',
    question: 'Is the discovery consultation really free?',
    answer: 'Yes. It is a short conversation to understand your goals, answer your questions, and suggest a practical next step with no obligation.',
    scope: 'booking',
  },
  {
    id: 'faq-booking-2',
    question: 'Can I cancel or pick another time later?',
    answer: 'Yes. Your confirmation screen and email include a secure manage link where you can cancel online before the meeting starts.',
    scope: 'booking',
  },
]

export const defaultMeetingTypes = [
  {
    id: 'consultation-30',
    name: 'Discovery consultation',
    durationMin: 30,
    bufferMin: 15,
    description: 'A focused first conversation about your goals, timeline, and the best next step.',
  },
]

export const defaultSettings = [
  ['company_name', 'Ismail Software House'],
  ['default_timezone', 'Asia/Karachi'],
  ['min_notice_hours', '24'],
  ['max_days_ahead', '60'],
]
