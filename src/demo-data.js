/* BandMate demo content — original practice material written for this app.
   Loaded before app.js. Exposes window.BandMateDemo = [readingTest, listeningTest].
   Test shape (shared with the import parser / engine):
   { id, title, skill, minutes, source, passages:[{id,title,paragraphs[],transcript}],
     groups:[{id,passageId,instruction,type,sharedOptions:[{value,label}]}],
     questions:[{id,number,groupId,passageId,type,prompt,options:[{value,label}],
                 answer,evidence,explanation,paraphrase:[[questionWord,passageWord]]}] }
   Question types: tfng | ynng | mcq | completion | matching | short
   Completion prompts contain "____" where the answer box goes. */
(function () {
  'use strict';

  var reading = {
    id: 'demo-reading-trees',
    title: 'Demo Reading — The Trees That Cool Our Cities',
    skill: 'reading',
    minutes: 20,
    source: 'demo',
    passages: [{
      id: 'p1',
      title: 'The Trees That Cool Our Cities',
      paragraphs: [
        'On a hot afternoon, the difference between a shaded street and an exposed one can be startling. In several large cities, researchers have measured surface temperatures on asphalt reaching 60 degrees Celsius, while the pavement beneath a mature tree only a few metres away stayed close to 35 degrees. Trees cool their surroundings in two ways. First, their canopies block sunlight before it can heat roads and buildings. Second, they release water vapour through tiny pores in their leaves, a process called transpiration, which draws heat out of the air in much the same way that sweating cools human skin.',
        'The benefits go well beyond comfort. A single large tree can absorb roughly 20 kilograms of carbon dioxide each year, and its leaves trap fine dust particles that would otherwise enter people\'s lungs. Hospitals in greener districts have recorded fewer admissions for heat-related illness during heatwaves, and shopkeepers on tree-lined streets report that customers linger longer and spend more. Property values, too, tend to rise where streets are planted with healthy trees, although this effect can push rents up and force poorer residents to move away.',
        'Yet planting a tree is not the same as growing one. Urban soils are often compacted by construction machinery until they are almost as hard as concrete, leaving little room for roots or water. Young trees are also vulnerable to drought in their first three summers, precisely when city budgets for watering are most likely to be cut. One study of newly planted street trees in a North American city found that nearly a third died within five years, mostly from lack of water rather than disease.',
        'Some cities have responded by treating trees as infrastructure, like bridges or water pipes, rather than decoration. Melbourne, for example, gave every street tree its own email address so that residents could report damage; instead of fault reports, the city received thousands of affectionate letters. More practically, engineers there now build underground soil vaults beneath pavements, giving roots the loose, moist soil they need without lifting the slabs above. Similar vaults in Stockholm have doubled the average lifespan of newly planted trees.',
        'Choosing the right species matters as much as planting technique. A tree that thrives in a wet climate may fail in a city that is becoming hotter and drier, so planners increasingly select species from warmer regions that can tolerate both drought and occasional flooding. Diversity is equally important: when a single species dominates, one pest or disease can wipe out an entire avenue, as happened with elm trees across Europe and North America in the twentieth century. A mixed planting, by contrast, loses only a fraction of its canopy to any one threat.',
        'None of this is cheap, but the arithmetic is changing. As heatwaves grow more frequent, the cost of cooling buildings, treating heat illness and repairing heat-damaged roads rises with them. Urban foresters argue that a tree is the rare piece of infrastructure that becomes more valuable the older it gets, providing more shade, cleaner air and greater carbon storage every year. The challenge is not really whether cities can afford to plant trees, they say, but whether they can afford the decades of care that turn a sapling into a canopy.'
      ]
    }],
    groups: [
      { id: 'g1', passageId: 'p1', type: 'tfng',
        instruction: 'Questions 1–4. Do the following statements agree with the information given in the passage? Write TRUE if the statement agrees with the information, FALSE if the statement contradicts the information, or NOT GIVEN if there is no information on this.' },
      { id: 'g2', passageId: 'p1', type: 'mcq',
        instruction: 'Questions 5–8. Choose the correct letter, A, B, C or D.' },
      { id: 'g3', passageId: 'p1', type: 'completion',
        instruction: 'Questions 9–11. Complete the summary below. Choose NO MORE THAN TWO WORDS from the passage for each answer.' },
      { id: 'g4', passageId: 'p1', type: 'matching',
        instruction: 'Questions 12–13. Which paragraph contains the following information? Write the correct letter, A–F. Paragraphs are lettered A (first) to F (last).',
        sharedOptions: [
          { value: 'A', label: 'Paragraph A' }, { value: 'B', label: 'Paragraph B' },
          { value: 'C', label: 'Paragraph C' }, { value: 'D', label: 'Paragraph D' },
          { value: 'E', label: 'Paragraph E' }, { value: 'F', label: 'Paragraph F' }
        ] }
    ],
    questions: [
      { id: 'q1', number: 1, groupId: 'g1', passageId: 'p1', type: 'tfng',
        prompt: 'Pavement in the shade of a large tree can be far cooler than exposed asphalt.',
        answer: 'TRUE',
        evidence: 'surface temperatures on asphalt reaching 60 degrees Celsius, while the pavement beneath a mature tree only a few metres away stayed close to 35 degrees',
        explanation: 'The passage gives 60°C for asphalt versus about 35°C under a mature tree, so the statement agrees.',
        paraphrase: [['far cooler', '60 degrees … stayed close to 35 degrees'], ['shade of a large tree', 'beneath a mature tree']] },
      { id: 'q2', number: 2, groupId: 'g1', passageId: 'p1', type: 'tfng',
        prompt: 'Transpiration cools the air by blocking sunlight.',
        answer: 'FALSE',
        evidence: 'they release water vapour through tiny pores in their leaves, a process called transpiration, which draws heat out of the air',
        explanation: 'Blocking sunlight is the first cooling method (the canopy). Transpiration is the second: releasing water vapour.',
        paraphrase: [['blocking sunlight', 'canopies block sunlight'], ['transpiration', 'release water vapour']] },
      { id: 'q3', number: 3, groupId: 'g1', passageId: 'p1', type: 'tfng',
        prompt: 'Most newly planted street trees die because of disease.',
        answer: 'FALSE',
        evidence: 'nearly a third died within five years, mostly from lack of water rather than disease',
        explanation: 'The study found lack of water, not disease, was the main cause of death.',
        paraphrase: [['die because of disease', 'died … rather than disease'], ['most', 'mostly from lack of water']] },
      { id: 'q4', number: 4, groupId: 'g1', passageId: 'p1', type: 'tfng',
        prompt: 'Residents of Melbourne were fined for damaging street trees.',
        answer: 'NOT GIVEN',
        evidence: 'Melbourne … gave every street tree its own email address so that residents could report damage',
        explanation: 'The passage mentions reporting damage by email, but says nothing about fines.',
        paraphrase: [['fined', '(not mentioned)'], ['damaging street trees', 'report damage']] },
      { id: 'q5', number: 5, groupId: 'g2', passageId: 'p1', type: 'mcq',
        prompt: 'According to the passage, one disadvantage of tree-lined streets is that',
        options: [
          { value: 'A', label: 'shops lose customers on hot days' },
          { value: 'B', label: 'rising property values may displace poorer residents' },
          { value: 'C', label: 'tree roots damage hospital buildings' },
          { value: 'D', label: 'dust collects on the leaves of the trees' }
        ],
        answer: 'B',
        evidence: 'Property values, too, tend to rise where streets are planted with healthy trees, although this effect can push rents up and force poorer residents to move away.',
        explanation: 'Higher property values push rents up, forcing poorer residents out — option B.',
        paraphrase: [['displace poorer residents', 'force poorer residents to move away'], ['rising property values', 'Property values … tend to rise']] },
      { id: 'q6', number: 6, groupId: 'g2', passageId: 'p1', type: 'mcq',
        prompt: 'Why do young street trees often fail to survive?',
        options: [
          { value: 'A', label: 'They are planted in the wrong season.' },
          { value: 'B', label: 'Their roots cannot grow in compacted soil and they receive too little water.' },
          { value: 'C', label: 'Residents deliberately damage them.' },
          { value: 'D', label: 'They are attacked by pests from other countries.' }
        ],
        answer: 'B',
        evidence: 'Urban soils are often compacted … leaving little room for roots or water. Young trees are also vulnerable to drought in their first three summers',
        explanation: 'Compacted soil plus drought/watering cuts are the two causes given.',
        paraphrase: [['fail to survive', 'died within five years'], ['too little water', 'lack of water']] },
      { id: 'q7', number: 7, groupId: 'g2', passageId: 'p1', type: 'mcq',
        prompt: 'What was unexpected about Melbourne\'s tree email scheme?',
        options: [
          { value: 'A', label: 'Residents sent affectionate letters instead of fault reports.' },
          { value: 'B', label: 'The email addresses stopped working.' },
          { value: 'C', label: 'Engineers refused to read the messages.' },
          { value: 'D', label: 'Other cities copied the scheme immediately.' }
        ],
        answer: 'A',
        evidence: 'instead of fault reports, the city received thousands of affectionate letters',
        explanation: 'The scheme was meant for damage reports, but people wrote loving letters instead.',
        paraphrase: [['unexpected', 'instead of fault reports'], ['affectionate letters', 'affectionate letters']] },
      { id: 'q8', number: 8, groupId: 'g2', passageId: 'p1', type: 'mcq',
        prompt: 'The writer\'s main point in the final paragraph is that',
        options: [
          { value: 'A', label: 'trees are too expensive for most cities' },
          { value: 'B', label: 'young trees are more valuable than old ones' },
          { value: 'C', label: 'long-term care, not planting, is the real challenge' },
          { value: 'D', label: 'heatwaves will soon become less frequent' }
        ],
        answer: 'C',
        evidence: 'The challenge is not really whether cities can afford to plant trees … but whether they can afford the decades of care that turn a sapling into a canopy.',
        explanation: 'The closing argument is about funding decades of care, not the planting itself.',
        paraphrase: [['long-term care', 'decades of care'], ['main point', 'The challenge is not really … but']] },
      { id: 'q9', number: 9, groupId: 'g3', passageId: 'p1', type: 'completion',
        prompt: 'Trees cool cities by shading surfaces and by releasing ____ through their leaves.',
        answer: 'water vapour',
        evidence: 'they release water vapour through tiny pores in their leaves',
        explanation: 'The summary mirrors the passage: "release water vapour". Two words, within the limit.',
        paraphrase: [['releasing', 'release'], ['through their leaves', 'through tiny pores in their leaves']] },
      { id: 'q10', number: 10, groupId: 'g3', passageId: 'p1', type: 'completion',
        prompt: 'In Stockholm, underground ____ have doubled how long new trees live.',
        answer: 'soil vaults',
        evidence: 'Similar vaults in Stockholm have doubled the average lifespan of newly planted trees.',
        explanation: 'The passage calls them "underground soil vaults".',
        paraphrase: [['how long new trees live', 'the average lifespan of newly planted trees'], ['doubled', 'doubled']] },
      { id: 'q11', number: 11, groupId: 'g3', passageId: 'p1', type: 'completion',
        prompt: 'Planners now choose species that can survive both drought and occasional ____.',
        answer: 'flooding',
        evidence: 'species from warmer regions that can tolerate both drought and occasional flooding',
        explanation: 'One word taken directly from the passage.',
        paraphrase: [['survive', 'tolerate'], ['choose species', 'select species']] },
      { id: 'q12', number: 12, groupId: 'g4', passageId: 'p1', type: 'matching',
        prompt: 'a warning about relying on only one type of tree',
        answer: 'E',
        evidence: 'when a single species dominates, one pest or disease can wipe out an entire avenue',
        explanation: 'Paragraph E discusses species choice and diversity, with the elm example.',
        paraphrase: [['only one type of tree', 'a single species dominates'], ['warning', 'can wipe out an entire avenue']] },
      { id: 'q13', number: 13, groupId: 'g4', passageId: 'p1', type: 'matching',
        prompt: 'an example of trees being treated like other city infrastructure',
        answer: 'D',
        evidence: 'Some cities have responded by treating trees as infrastructure, like bridges or water pipes, rather than decoration.',
        explanation: 'Paragraph D opens with exactly this idea, then gives Melbourne and Stockholm.',
        paraphrase: [['treated like other city infrastructure', 'treating trees as infrastructure, like bridges or water pipes']] }
    ]
  };

  var listeningTranscript = [
    'Receptionist: Good morning, Riverside Sports Centre, how can I help?',
    'Tom: Hi, I\'d like to join the centre. I\'ve just moved to the area.',
    'Receptionist: Welcome! Let me take some details. Your full name, please?',
    'Tom: Tom Ellery. That\'s E double L, E R Y.',
    'Receptionist: And your date of birth?',
    'Tom: The fourteenth of March, nineteen ninety-eight.',
    'Receptionist: Thank you. Which membership are you interested in? We have off-peak, which is weekdays before four o\'clock, or full membership with access at any time.',
    'Tom: I work during the day, so I think I need the full one. How much is that?',
    'Receptionist: Full membership is forty-two pounds a month, and there\'s a joining fee of twenty-five pounds, but that fee is waived if you sign up this week.',
    'Tom: Great. Does that include classes?',
    'Receptionist: Classes are included, yes, except for the climbing wall, which costs six pounds a session for members. The swimming pool is included too, but please note it closes for cleaning every Tuesday morning until eleven.',
    'Tom: OK. And what about parking? I\'ll probably drive here after work.',
    'Receptionist: There\'s a car park behind the building. Members park free for up to three hours, but you must register your number plate at reception on your first visit.',
    'Tom: Right. One more thing — can I bring a friend sometimes?',
    'Receptionist: You get two free guest passes every month. After that, guests pay eight pounds. Now, would you like a tour of the facilities?',
    'Tom: Yes, please. I\'m especially interested in the gym — is it busy in the evenings?',
    'Receptionist: It gets busy after six, but we\'ve just added a second weights room, so there\'s rarely a queue now. Let me show you around.'
  ].join('\n');

  var listening = {
    id: 'demo-listening-sports',
    title: 'Demo Listening — Joining a Sports Centre',
    skill: 'listening',
    minutes: 12,
    source: 'demo',
    passages: [{
      id: 'p1',
      title: 'Section 1 — Joining a Sports Centre',
      paragraphs: [],
      transcript: listeningTranscript
    }],
    groups: [
      { id: 'g1', passageId: 'p1', type: 'completion',
        instruction: 'Questions 1–5. Complete the membership form below. Write NO MORE THAN TWO WORDS AND/OR A NUMBER for each answer.' },
      { id: 'g2', passageId: 'p1', type: 'mcq',
        instruction: 'Questions 6–8. Choose the correct letter, A, B or C.' },
      { id: 'g3', passageId: 'p1', type: 'matching',
        instruction: 'Questions 9–10. What does the receptionist say about each facility? Choose the correct letter, A–D.',
        sharedOptions: [
          { value: 'A', label: 'included in the membership price' },
          { value: 'B', label: 'costs extra for members' },
          { value: 'C', label: 'closed at certain times' },
          { value: 'D', label: 'recently expanded' }
        ] }
    ],
    questions: [
      { id: 'q1', number: 1, groupId: 'g1', passageId: 'p1', type: 'completion',
        prompt: 'Surname: ____', answer: 'Ellery',
        evidence: 'Tom Ellery. That\'s E double L, E R Y.',
        explanation: 'He spells it out: E-L-L-E-R-Y.' },
      { id: 'q2', number: 2, groupId: 'g1', passageId: 'p1', type: 'completion',
        prompt: 'Date of birth: 14 March ____', answer: '1998',
        evidence: 'The fourteenth of March, nineteen ninety-eight.',
        explanation: '"Nineteen ninety-eight" = 1998.' },
      { id: 'q3', number: 3, groupId: 'g1', passageId: 'p1', type: 'completion',
        prompt: 'Membership type: ____', answer: 'full',
        evidence: 'I work during the day, so I think I need the full one.',
        explanation: 'Off-peak is weekdays before four; Tom works days, so he chooses full membership.' },
      { id: 'q4', number: 4, groupId: 'g1', passageId: 'p1', type: 'completion',
        prompt: 'Monthly cost: £____', answer: '42',
        evidence: 'Full membership is forty-two pounds a month',
        explanation: '£42 a month. The £25 joining fee is waived this week — a distractor.' },
      { id: 'q5', number: 5, groupId: 'g1', passageId: 'p1', type: 'completion',
        prompt: 'Free guest passes per month: ____', answer: '2 / two',
        evidence: 'You get two free guest passes every month.',
        explanation: 'Two free passes; extra guests pay £8.' },
      { id: 'q6', number: 6, groupId: 'g2', passageId: 'p1', type: 'mcq',
        prompt: 'Why does Tom choose full membership?',
        options: [
          { value: 'A', label: 'It is cheaper than off-peak.' },
          { value: 'B', label: 'He cannot come during off-peak hours.' },
          { value: 'C', label: 'It includes the climbing wall.' }
        ],
        answer: 'B',
        evidence: 'off-peak, which is weekdays before four o\'clock … I work during the day, so I think I need the full one',
        explanation: 'He works during the day, so weekday-before-4 access does not suit him.' },
      { id: 'q7', number: 7, groupId: 'g2', passageId: 'p1', type: 'mcq',
        prompt: 'What must Tom do before parking at the centre?',
        options: [
          { value: 'A', label: 'Pay for three hours in advance.' },
          { value: 'B', label: 'Register his number plate at reception.' },
          { value: 'C', label: 'Book a space online.' }
        ],
        answer: 'B',
        evidence: 'you must register your number plate at reception on your first visit',
        explanation: 'Parking is free for members up to three hours, after registering the plate.' },
      { id: 'q8', number: 8, groupId: 'g2', passageId: 'p1', type: 'mcq',
        prompt: 'The joining fee is',
        options: [
          { value: 'A', label: '£25, but free this week' },
          { value: 'B', label: '£42, paid monthly' },
          { value: 'C', label: '£6 per session' }
        ],
        answer: 'A',
        evidence: 'there\'s a joining fee of twenty-five pounds, but that fee is waived if you sign up this week',
        explanation: '£42 is the monthly cost and £6 is the climbing wall — both distractors.' },
      { id: 'q9', number: 9, groupId: 'g3', passageId: 'p1', type: 'matching',
        prompt: 'the climbing wall', answer: 'B',
        evidence: 'except for the climbing wall, which costs six pounds a session for members',
        explanation: 'Classes are included except the climbing wall, which costs extra.' },
      { id: 'q10', number: 10, groupId: 'g3', passageId: 'p1', type: 'matching',
        prompt: 'the swimming pool', answer: 'C',
        evidence: 'The swimming pool is included too, but please note it closes for cleaning every Tuesday morning until eleven.',
        explanation: 'The pool is included, but closed Tuesday mornings for cleaning.' }
    ]
  };

  window.BandMateDemo = [reading, listening];
})();
