// Adds 11 values:  Philosophy: Virtue Ethics, Skepticism, Relativism (only if your project has the philosophy category)
//                  Social Control: Free Speech Absolutism, Rehabilitationism, Mass Surveillance
//                  Nation: Open Borders, Restrictionism      Authority: Sortition, Liquid Democracy      Culture: Secularism
// For each: its name, definition, icon source, quiz question(s), stances on the ideologies that fit, and (where the stance is
// 0.5 or more) a reasoned sentence in that ideology's definition, as tools/check_definitions.py requires.
// Weaker stances (0.4 or less) are added for ideologies that hold related values, worked out from their existing stances.
// Run from the repo root:  node tools/add_new_values.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const q = s => JSON.stringify(s);
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const FSA = 'free_speech_absolutism', RH = 'rehabilitationism', MS = 'mass_surveillance', OB = 'open_borders', RS = 'restrictionism';
const SO = 'sortition', LD = 'liquid_democracy', SE = 'secularism', VE = 'virtue_ethics', SK = 'skepticism', RL = 'relativism';

const VALUES = {
    [FSA]: { cat: 'social_control', name: 'Free Speech Absolutism', desc: 'A position that expression should be protected without exception: no opinion, however offensive, false, hateful or dangerous, may be banned, punished or censored by the state, and only direct physical harm or violence may be restricted. It treats the open contest of ideas as the only legitimate answer to bad speech.' },
    [RH]: { cat: 'social_control', name: 'Rehabilitationism', desc: 'A view of criminal justice that aims to reform offenders rather than punish them: education, treatment, work training and social support prepare people to return to society, with prison used sparingly, humanely and as a last resort. It treats crime largely as the result of circumstances that can be changed.' },
    [MS]: { cat: 'social_control', name: 'Mass Surveillance', desc: 'A system in which the state, or firms working with it, monitors the whole population continuously, recording the communications, movements, purchases and online activity of everyone and not only of suspects, so that deviance can be detected, deterred and recorded in advance. It treats privacy as incompatible with the aims of order, security or control.' },
    [OB]: { cat: 'nation', name: 'Open Borders', desc: 'A position that people should be free to cross borders, live and work wherever they choose, with no general immigration controls, treating the freedom to move as an individual right or an economic good that states should not restrict by nationality.' },
    [RS]: { cat: 'nation', name: 'Restrictionism', desc: 'A position that immigration should be limited, selective and tightly controlled by the state, in order to protect jobs and wages, public services, security or the cohesion and character of the existing society, with admission by quota, skill or ancestry and strict enforcement.' },
    [SO]: { cat: 'authority', name: 'Sortition', desc: 'The selection of public officeholders, jurors and members of citizens\' assemblies by random lot from the whole citizenry, used in place of or beside elections, so that ordinary people take part in judging and deciding and the powerful cannot buy or campaign their way in. Practiced in ancient Athens and revived in modern citizens\' assemblies and juries.' },
    [LD]: { cat: 'authority', name: 'Liquid Democracy', desc: 'A voting model in which each citizen may vote directly on any issue or delegate their vote, by topic or in general, to someone they trust, who can pass it on further, and may take it back at any time, combining direct and representative democracy through revocable chains of delegation.' },
    [SE]: { cat: 'culture', name: 'Secularism', desc: 'The principle that religion and the state should be separate: government, law, courts and public schools stay neutral among faiths and non-belief, no religion is established, and religious authorities hold no public power, while individuals remain free to believe and worship privately, as in French laicite and the American separation of church and state.' },
    [VE]: { cat: 'philosophy', name: 'Virtue Ethics', desc: 'An ethical tradition, running from Aristotle to modern neo-Aristotelians, that judges actions by the character of the person who acts: good conduct flows from cultivated virtues such as courage, honesty, justice and practical wisdom, and a good life means developing them within a community.' },
    [SK]: { cat: 'philosophy', name: 'Skepticism', desc: 'A philosophical stance that doubts claims to certain knowledge and suspends judgement until they are tested by evidence and argument, holding that confident belief outruns what can be shown, whether about the senses, authority or metaphysics.' },
    [RL]: { cat: 'philosophy', name: 'Relativism', desc: 'A philosophical view that truth, knowledge and moral standards are relative to a culture, framework or point of view, so that no single standpoint can be shown to outrank the others.' }
};

// quiz: where each value is reached. tree = category, node = question id, text = the new option
const QUIZ = [
    { value: FSA, cat: 'social_control', node: 'sc1', text: 'Not even on speech: every opinion may be said, however hateful, false or dangerous, and only physical violence is the state\'s business' },
    { value: RH, cat: 'social_control', node: 'sc_protect', text: 'Helping offenders change: treatment, schooling and support that prepare them to rejoin society, with prison as a last resort' },
    { value: MS, cat: 'social_control', node: 'sc_total', text: 'A standing system that records everyone\'s messages, movements and purchases, so that nothing important stays hidden' },
    { value: LD, cat: 'authority', node: 'a_direct', text: 'Vote yourself on any issue, or lend your vote to someone you trust and take it back whenever you like', before: 'a_other' },
    { value: SO, cat: 'authority', node: 'a_other', text: 'Citizens picked by lottery to sit on juries and assemblies that decide or check the elected, with lots used alongside elections', before: 'ochlocracy' },
    { value: SE, cat: 'culture', node: 'c_reform', text: 'Keeping religion out of government and public institutions, so that law and schools stay neutral among faiths and non-belief' }
];
const BORDERS_NODE = {
    id: 'n_borders', text: 'How open should the border be?', options: [
        { text: 'Open to everyone: people may cross, settle and work wherever they choose, without immigration controls', next: OB },
        { text: 'A selective border: immigration kept low and tightly controlled, to protect jobs, security and the cohesion of those already living there', next: RS }
    ]
};
const BORDERS_OPTION = { text: 'Whoever may come in: the rules for who may cross the border and settle among you', next: 'n_borders' };
const PHILOSOPHY_QUIZ = [   // used when the philosophy category exists: node p_ethics / p_know (or p1 in the old one-question tree)
    { value: VE, node: 'p_ethics', text: 'Ask what a person of good character, with courage, honesty and fairness, would do, and try to become that person' },
    { value: RL, node: 'p_ethics', text: 'It depends on whose standards you use: communities judge such cases differently, and none of them gets the final word' },
    { value: SK, node: 'p_know', text: 'You stay unconvinced for now: it is easy to be sure and still wrong, so you wait until the claim survives hard questions' }
];

// [ideology, value, stance, sentence]. A sentence is required from 0.5 up; it ends with the value's name in brackets.
const S = [
    // ================= Free Speech Absolutism =================
    ['Cyber-Libertarianism', FSA, .9, `Every network and platform should carry any message without gatekeepers, because censorship online is easily evaded and the free flow of information protects people from their rulers (Free Speech Absolutism).`],
    ['Crypto-Anarchism', FSA, .9, `Encrypted channels let anyone publish and speak without permission, since no authority should be able to read, filter or punish what people say to one another (Free Speech Absolutism).`],
    ['Pirate Politics', FSA, .8, `Information, art and opinion should circulate without takedowns or filters, because restrictions on sharing ideas serve gatekeepers more than they protect the public (Free Speech Absolutism).`],
    ['Anarcho-Capitalism', FSA, .8, `No law may forbid any statement, since a free society answers offensive words with refusal to trade or listen and not with force, so that only fraud and threats are punishable (Free Speech Absolutism).`],
    ['Market Anarchism', FSA, .8, `Speech must stay free of every legal penalty, because voluntary persuasion and boycott are the proper remedies for views that people dislike (Free Speech Absolutism).`],
    ['Classical Liberalism', FSA, .7, `Even false and offensive opinions deserve protection, because open argument is how a society discovers error and keeps its rulers in check (Free Speech Absolutism).`],
    ['Objectivism', FSA, .7, `The right to express ideas is absolute as long as nobody is physically coerced, since a mind cannot work under threat of punishment for its conclusions (Free Speech Absolutism).`],
    ['Ingsoc', FSA, -.9, `Speech is policed down to private thought, because the ruling party must control what people can say, remember and even imagine (against Free Speech Absolutism).`],
    ['One State Benefactorism', FSA, -.9, `Public expression is shaped by the state, since uncontrolled speech would disturb the calculated happiness of its citizens (against Free Speech Absolutism).`],
    ['Gileadism', FSA, -.9, `Speech is limited by scripture and by the regime's censors, because blasphemy and dissent endanger the sacred order (against Free Speech Absolutism).`],
    ['Fireman Statism', FSA, -.9, `Books and dangerous opinions are burned and suppressed, since the state wants a population untroubled by ideas (against Free Speech Absolutism).`],
    ['Juche', FSA, -.9, `Public statements are bound to the leader's line, because criticism of the leadership would weaken the unity of the people (against Free Speech Absolutism).`],
    ['Stalinism', FSA, -.8, `Speech that departs from the party line is suppressed as counterrevolutionary, since the state must protect socialist construction from hostile propaganda (against Free Speech Absolutism).`],
    ['Neolibertarianism', FSA, .4], ['Libertarian Conservatism', FSA, .4], ['Agorism', FSA, .4], ['Left-Agorism', FSA, .4], ['Insurrectionary Anarchism', FSA, .4],
    ['Social Libertarianism', FSA, .4], ['Bleeding-Heart Libertarianism', FSA, .4], ['Paleolibertarianism', FSA, .4], ['Agorist Minarchism', FSA, .4], ['Libertarian Helveticism', FSA, .4],
    ['Italian Fascism', FSA, -.4], ['National-Socialism', FSA, -.4], ['Neo-Nazism', FSA, -.4], ['World State Fordism', FSA, -.4], ['Obliteration of the Self', FSA, -.4],
    ['Cyberpunk Corpostatism', FSA, -.4], ['Putinism', FSA, -.4], ['Marxism-Leninism', FSA, -.4], ['Clerical Fascism', FSA, -.4],
    // ================= Rehabilitationism =================
    ['Social Democracy', RH, .8, `Crime is addressed through schooling, treatment and employment programmes, because offenders who regain a stake in society are less likely to harm others again (Rehabilitationism).`],
    ['Nordic Model', RH, .8, `Prisons are small, open and humane, with education and therapy inside, since the aim of confinement is to return people to ordinary life (Rehabilitationism).`],
    ['Christian Anarchism', RH, .7, `Wrongdoers are met with forgiveness and practical help, because the dignity of every person is never forfeited and love can restore what punishment destroys (Rehabilitationism).`],
    ['Catholic Workerism', RH, .7, `Prisoners are visited, housed and helped back to work, since works of mercy call for restoring people and not for discarding them (Rehabilitationism).`],
    ['Democratic Socialism', RH, .7, `Poverty and neglect are treated as the roots of crime, so that jobs, housing and counselling are offered in place of long sentences (Rehabilitationism).`],
    ['Bleeding-Heart Liberalism', RH, .7, `Offenders are given counselling, skills and a second chance, because compassion and evidence show that treatment reduces repeat crime better than harsh terms (Rehabilitationism).`],
    ['Gandhian Socialism', RH, .6, `Criminals are regarded as patients in need of moral healing and honest work, since hatred should be directed at the wrongdoing and not at the doer (Rehabilitationism).`],
    ['National-Socialism', RH, -.8, `Offenders are removed or destroyed instead of reformed, because the national community must be purified of those judged unfit to belong to it (against Rehabilitationism).`],
    ['Hard Right Paleoconservatism', RH, -.7, `Long, certain sentences are preferred to programmes of treatment, since fear of consequences and firm moral judgement deter crime better than leniency (against Rehabilitationism).`],
    ['Kjærsgaardism', RH, -.7, `Criminals face tough penalties and expulsion, because the law-abiding majority comes first and softer measures send the wrong message (against Rehabilitationism).`],
    ['Police Labourism', RH, -.7, `Visible policing and stern punishment protect working neighbourhoods, since offenders who prey on the poor deserve consequences before counselling (against Rehabilitationism).`],
    ['Gileadism', RH, -.7, `Sinners are punished publicly and severely, because the regime's divine law demands penance and example and not therapy (against Rehabilitationism).`],
    ['Social Liberalism', RH, .4], ['Left-Social Democracy', RH, .4], ['Christian Democracy', RH, .4], ['Christian Social Democracy', RH, .4], ['Green Social Democracy', RH, .4],
    ['Liberal Socialism', RH, .4], ['Anarcho-Communism', RH, .4], ['Mutualism', RH, .4], ['Libertarian Socialism', RH, .4],
    ['Old Right Paleoconservatism', RH, -.4], ['National Conservatism', RH, -.4], ['Putinism', RH, -.4], ['Neoconservatism', RH, -.4], ['Italian Fascism', RH, -.4], ['Neo-Nazism', RH, -.4], ['Fireman Statism', RH, -.4],
    // ================= Mass Surveillance =================
    ['Ingsoc', MS, .9, `Telescreens and informers watch every citizen at all times, because the ruling party must see and record everything people say, do and think (Mass Surveillance).`],
    ['One State Benefactorism', MS, .9, `Citizens live behind glass walls and are followed by guardians, so that nothing in private life escapes the calculation of the state (Mass Surveillance).`],
    ['Cyberpunk Corpostatism', MS, .9, `Corporations track purchases, locations and behaviour through devices and networks, since data on every person is the raw material of profit and control (Mass Surveillance).`],
    ['Techno-Fascism', MS, .8, `Sensors, databases and algorithms monitor the whole population, because a technological state can only act with complete knowledge of its people (Mass Surveillance).`],
    ['Juche', MS, .8, `Neighbourhood watch units and informers report on each household, since the leadership must know of every sign of disloyalty (Mass Surveillance).`],
    ['Putinism', MS, .7, `Security services collect communications and monitor opponents on a wide scale, because order and loyalty depend on knowing what the population is doing (Mass Surveillance).`],
    ['Stalinism', MS, .8, `The secret police and informers watch workplaces and neighbourhoods, since enemies of the revolution are presumed to hide among ordinary people (Mass Surveillance).`],
    ['American Technocracy', MS, .6, `Sensors and databases gather data on production and behaviour, because rational planning of society requires complete and continuous measurement (Mass Surveillance).`],
    ['Crypto-Anarchism', MS, -1, `Strong cryptography shields every message from the eyes of governments and firms, because private communication is a basic condition of freedom (against Mass Surveillance).`],
    ['Cyber-Libertarianism', MS, -.9, `Data collection on citizens is resisted by encryption and open software, since networks should serve their users and not watch them (against Mass Surveillance).`],
    ['Pirate Politics', MS, -.8, `Blanket retention of communication data is opposed, because a free society cannot be built on suspicion of everyone (against Mass Surveillance).`],
    ['Agorism', MS, -.9, `Counter-economic activity hides from state eyes and tax collectors, since voluntary exchange must be protected from tracking by any authority (against Mass Surveillance).`],
    ['Insurrectionary Anarchism', MS, -.9, `Cameras and databases are attacked and evaded, because monitoring is a tool for pacifying and controlling those who resist (against Mass Surveillance).`],
    ['Anarcho-Capitalism', MS, -.7, `The state has no right to read private records, since monitoring people who have done no wrong violates property in their own persons (against Mass Surveillance).`],
    ['Fireman Statism', MS, .4], ['Obliteration of the Self', MS, .4], ['World State Fordism', MS, .4], ['Gileadism', MS, .4], ['Post-Soviet Autocracy', MS, .4], ['Neo-Bolshevism', MS, .4],
    ['Cybernetic Socialism', MS, .4], ['Cyber-Communism', MS, .4], ['Police Labourism', MS, .4], ['Right-Social Authoritarianism', MS, .4],
    ['Left-Agorism', MS, -.4], ['Market Anarchism', MS, -.4], ['Neolibertarianism', MS, -.4], ['Libertarian Conservatism', MS, -.4], ['Paleolibertarianism', MS, -.4], ['Social Libertarianism', MS, -.4],
    ['Anarcho-Communism', MS, -.4], ['Libertarian Socialism', MS, -.4], ['Anarcho-Syndicalism', MS, -.4], ['Objectivism', MS, -.4], ['Libertarian Municipalism', MS, -.4], ['Classical Liberalism', MS, -.4],
    // ================= Open Borders =================
    ['Anarcho-Communism', OB, .8, `Borders are lines drawn by states to divide working people, so that everyone should be free to travel and settle wherever life takes them (Open Borders).`],
    ['Left-Agorism', OB, .8, `People and labour should move across every frontier, because immigration controls are state barriers that deny the poor a way out of misery (Open Borders).`],
    ['Neolibertarianism', OB, .8, `Anyone may live and work anywhere with a willing employer or landlord, since the state has no right to prevent peaceful exchange across a line on a map (Open Borders).`],
    ['Bleeding-Heart Libertarianism', OB, .8, `Controls on movement trap the poor in places of misfortune, so that justice requires admitting every peaceful newcomer (Open Borders).`],
    ['Cosmopolitan Distributism', OB, .7, `Families should be free to move and settle where land and work exist, because ownership spreads best when people are not tied to a birthplace (Open Borders).`],
    ['Classical Liberalism', OB, .6, `Trade in goods and labour should cross borders freely, since each person's right to seek a better life does not stop at a frontier (Open Borders).`],
    ['Neo-Nazism', OB, -1, `Entry of other peoples is refused entirely, because the survival of the race requires a homeland closed to foreign blood (against Open Borders).`],
    ['National-Socialism', OB, -1, `Immigration is blocked and foreigners are expelled, since the national community must be kept pure and protected from racial mixing (against Open Borders).`],
    ['Kjærsgaardism', OB, -1, `Entry is sharply curtailed, because the welfare state and the national culture cannot absorb unlimited arrivals (against Open Borders).`],
    ['Buchanan Paleoconservatism', OB, -.9, `Immigration is cut back, since a country that loses control of its borders loses its jobs, language and identity (against Open Borders).`],
    ['Volkism', OB, -.9, `Newcomers are kept out of the homeland, because the people is a community of descent that outsiders cannot join (against Open Borders).`],
    ['Anarcho-Capitalism', OB, .4], ['Market Anarchism', OB, .4], ['Libertarian Socialism', OB, .4], ['Insurrectionary Anarchism', OB, .4], ['Trotskyism', OB, .4], ['Luxemburgism', OB, .4],
    ['Panarchism', OB, .4], ['Cyber-Libertarianism', OB, .4], ['Pirate Politics', OB, .4], ['Social Libertarianism', OB, .4], ['Geolibertarianism', OB, .4],
    ['Ethnonationalist Kemalism', OB, -.4], ['Hard Right Paleoconservatism', OB, -.4], ['Old Right Paleoconservatism', OB, -.4], ['National Conservatism', OB, -.4], ['Eneasism', OB, -.4], ['National-Anarchism', OB, -.4], ['Social Nationalism', OB, -.4],
    // ================= Restrictionism =================
    ['Kjærsgaardism', RS, .9, `Immigration is capped and screened tightly, because the welfare state and public safety depend on a small and well-integrated intake (Restrictionism).`],
    ['Buchanan Paleoconservatism', RS, .9, `Arrivals are limited by strict quotas, since a nation must decide who joins it and protect the wages of its own working people (Restrictionism).`],
    ['Hard Right Paleoconservatism', RS, .9, `Entry is permitted only on narrow terms with firm enforcement, because mass settlement strains schools, neighbourhoods and common loyalties (Restrictionism).`],
    ['National Conservatism', RS, .8, `Admission follows the national interest and the country's capacity to assimilate, so that newcomers must be few enough to adopt its customs (Restrictionism).`],
    ['Neo-Nazism', RS, .9, `Foreigners are barred and removed, because the homeland belongs to one people whose blood must not be mixed (Restrictionism).`],
    ['National-Socialism', RS, .9, `Settlement by foreigners is prohibited, since citizenship is reserved for members of the people by descent (Restrictionism).`],
    ['Volkism', RS, .8, `Settlement is barred for anyone outside the people, since the homeland is the inheritance of those born into its community (Restrictionism).`],
    ['Anarcho-Communism', RS, -.8, `Quotas, fences and deportations are rejected, because no human being is illegal and the freedom to move belongs to everyone (against Restrictionism).`],
    ['Left-Agorism', RS, -.8, `Border enforcement is rejected since it punishes peaceful people for seeking work and safety (against Restrictionism).`],
    ['Neolibertarianism', RS, -.7, `Immigration quotas are rejected, because workers and employers should be free to contract without state permission (against Restrictionism).`],
    ['Bleeding-Heart Libertarianism', RS, -.8, `Limits on arrival are rejected, since they keep the global poor from opportunities that justice demands should be open (against Restrictionism).`],
    ['Old Right Paleoconservatism', RS, .4], ['Ethnonationalist Kemalism', RS, .4], ['Eneasism', RS, .4], ['National-Anarchism', RS, .4], ['Social Nationalism', RS, .4], ['Right-Social Authoritarianism', RS, .4],
    ['Anarcho-Capitalism', RS, -.4], ['Market Anarchism', RS, -.4], ['Libertarian Socialism', RS, -.4], ['Cosmopolitan Distributism', RS, -.4], ['Classical Liberalism', RS, -.4], ['Trotskyism', RS, -.4], ['Insurrectionary Anarchism', RS, -.4],
    // ================= Sortition =================
    ['Radicalism', SO, .6, `Citizens' juries and panels chosen by lot review laws and check the powerful, because chosen amateurs are harder to corrupt than campaigners funded by interests (Sortition).`],
    ['Pirate Politics', SO, .5, `Groups of randomly drawn citizens scrutinize proposals and deliberate, since a sample of the public speaks for it better than a party machine (Sortition).`],
    ['Autocratic Monarchism', SO, -.8, `Offices are held by those born or trained to rule, because choosing by lot would put untried people in charge of the state (against Sortition).`],
    ['Neo-Absolutism', SO, -.8, `Power belongs to the sovereign alone, since public office should never be handed to random citizens who lack authority or training (against Sortition).`],
    ['Yarvinism', SO, -.8, `Governance is entrusted to competent managers, because chance cannot select the skill that running a state requires (against Sortition).`],
    ['Optimateism', SO, -.7, `Rule belongs to the best, as chosen by virtue and standing, since drawing lots gives the incompetent the same weight as the wise (against Sortition).`],
    ['Democratic Confederalism', SO, .4], ['Libertarian Municipalism', SO, .4], ['Left-Wing Populism', SO, .3], ['Democratic Socialism', SO, .3],
    // ================= Liquid Democracy =================
    ['Pirate Politics', LD, .9, `Every member votes on any proposal or hands that vote to a trusted person who may be recalled at any moment, because power should flow from the people through revocable trust (Liquid Democracy).`],
    ['Cyber-Libertarianism', LD, .6, `Software lets people pass their votes to others and withdraw them at will, since networks make flexible, voluntary representation practical (Liquid Democracy).`],
    ['Cyber-Federalism', LD, .6, `Citizens delegate votes along chains of trust across levels of government, because online tools can make representation as fluid as the issues themselves (Liquid Democracy).`],
    ['Technoliberalism', LD, .5, `Digital platforms let voters choose between speaking for themselves and lending their voice to experts they trust, since participation should match each person's time and knowledge (Liquid Democracy).`],
    ['Neo-Absolutism', LD, -.7, `Power is not passed upward by the governed, because sovereignty rests with a ruler whom the votes of subjects cannot bind (against Liquid Democracy).`],
    ['Yarvinism', LD, -.7, `Citizens are not asked to vote on anything, since rule by delegated popular choice is slow, easy to manipulate and unsuited to competent management (against Liquid Democracy).`],
    ['American Technocracy', LD, -.6, `Decisions are left to qualified experts and not to chains of delegated votes, because technical questions are not settled by popularity (against Liquid Democracy).`],
    // ================= Secularism =================
    ['Classical Kemalism', SE, .9, `The state keeps religion out of law, schooling and public office, because modern citizenship requires that faith be a private matter (Secularism).`],
    ['Left Kemalism', SE, .8, `Religious authority is removed from public institutions, since progress for working people depends on a state that answers to citizens and not to clerics (Secularism).`],
    ['Liberal Kemalism', SE, .8, `Government stays neutral between faiths and between belief and unbelief, because equal freedom of conscience requires a public space that favours none (Secularism).`],
    ['Radicalism', SE, .7, `Church and state are separated and public schools are free of religious teaching, since equal citizens should not be bound by the doctrines of one denomination (Secularism).`],
    ['Social Liberalism', SE, .6, `Public services and law are kept neutral toward religion, because everyone, whatever they believe, should be treated alike by the state (Secularism).`],
    ['Gaullism', SE, .6, `The republic is neutral in matters of faith, since national unity rests on a common civic life above religious differences (Secularism).`],
    ['Gileadism', SE, -1, `Religious law governs the state and the household alike, because scripture and not a neutral government defines what is permitted (against Secularism).`],
    ['Developmental Theocracy', SE, -1, `Clerical authority directs public policy and education, since faith is held to be the foundation of order and progress (against Secularism).`],
    ['Theocratic Distributism', SE, -.9, `A particular church guides the economy and the law, because social justice is believed to come from revealed teaching and not from neutrality (against Secularism).`],
    ['Integralism', SE, -.9, `The state serves the church's ends and the law follows its doctrine, since a neutral political order is held to deny the truth about the human good (against Secularism).`],
    ['Clerical Monarchism', SE, -.9, `Crown and altar are joined, because the throne draws its legitimacy from the church and must defend it (against Secularism).`],
    ['Carlism', SE, -.8, `The kingdom defends the Catholic faith in its laws and institutions, since religious unity is regarded as the base of the nation (against Secularism).`],
    ['Classical Liberalism', SE, .4], ['Marxism-Leninism', SE, .4], ['Hoxhaism', SE, .4], ['Objectivism', SE, .4], ['Democratic Socialism', SE, .4], ['Social Democracy', SE, .4],
    ['Pirate Politics', SE, .4], ['Conservative Kemalism', SE, .4], ['Socialist Kemalism', SE, .4], ['Centrist Kemalism', SE, .4], ['Marxism-Kemalism', SE, .4], ['Nationalist Kemalism', SE, .4],
    ['Ethnonationalist Kemalism', SE, .4], ['Social Gaullism', SE, .4],
    ['Catholic Social Teaching', SE, -.4], ['Christian Democracy', SE, -.4], ['Brazilian Integralism', SE, -.4], ['Rexism', SE, -.4], ['Clerical Fascism', SE, -.4], ['Clerical Conservatism', SE, -.4],
    // ================= Philosophy =================
    ['Catholic Social Teaching', VE, .6, `Moral life is shaped by habits of prudence, justice, courage and temperance, because human flourishing comes from cultivated character within family and community (Virtue Ethics).`],
    ['Gandhian Socialism', VE, .6, `Truthfulness, self-discipline and nonviolence are practiced daily, since a just society grows from people who have trained themselves in goodness (Virtue Ethics).`],
    ['Red Toryism', VE, .5, `Good conduct is taught by example and shared habits in churches, guilds and neighbourhoods, because virtue is learned in communities and not decreed by law (Virtue Ethics).`],
    ['Paternalistic Conservatism', VE, .4], ['Communal Distributism', VE, .4], ['Social Distributism', VE, .4], ['Utopian Communitarianism', VE, .4], ['Christian Democracy', VE, .4],
    ['One-Nation Conservatism', SK, .5, `Large schemes of social improvement are doubted, since no planner can foresee what a change will do to a complex inheritance (Skepticism).`],
    ['Classical Liberalism', SK, .5, `Claims to certain knowledge are doubted, so that power is limited by the humility of those who admit they may be wrong (Skepticism).`],
    ['Post-Anarchism', SK, .6, `Fixed foundations and grand theories are questioned, because every claim to universal truth hides a will to power that deserves suspicion (Skepticism).`],
    ['Objectivism', SK, -.7, `Doubt about whether reason can know reality is rejected, because the mind grasps facts directly and certainty is available to those who think logically (against Skepticism).`],
    ['Marxism-Leninism', SK, -.5, `Doubt about the laws of history is rejected, since scientific analysis of class struggle yields secure knowledge on which the party acts (against Skepticism).`],
    ['Gileadism', SK, -.6, `Questioning of the regime's doctrine is forbidden, because its scripture is held to be beyond doubt (against Skepticism).`],
    ['Whiggism', SK, .4], ['Liberal Toryism', SK, .4], ['Post-left', SK, .4],
    ['Post-Anarchism', RL, .6, `Truths and moral codes are seen as products of culture and standpoint, so that no single viewpoint is entitled to command others (Relativism).`],
    ['Post-left', RL, .5, `Universal moral claims are treated with suspicion, because they are the voice of one tradition presented as the voice of all (Relativism).`],
    ['Objectivism', RL, -.9, `Morality is objective and knowable, since values are rooted in the nature of human life and not in opinion or culture (against Relativism).`],
    ['Integralism', RL, -.7, `Moral truth is the same for all peoples, because it comes from a natural and divine order that culture cannot change (against Relativism).`],
    ['Catholic Social Teaching', RL, -.7, `Natural law binds everyone alike, so that moral norms are discovered by reason and are not invented by societies (against Relativism).`],
    ['Gileadism', RL, -.8, `One divine code is valid for every person, because scripture rules out the idea that morality varies from one culture to another (against Relativism).`],
    ['Ego-Mutualism', RL, .4], ['Ego-Communism', RL, .4], ['Clerical Conservatism', RL, -.4], ['Developmental Theocracy', RL, -.5, `Faith is held to give one truth for every nation, since divine order does not bend to the customs of any people (against Relativism).`]
];

// weaker stances worked out from the existing ones (at most 0.4), for ideologies not listed above for that value
const DERIVE = [
    { value: MS, from: 'securitism', min: .6, sign: 1, to: .4 }, { value: MS, from: 'civil_libertarianism', min: .7, sign: -1, to: -.4 },
    { value: FSA, from: 'civil_libertarianism', min: .7, sign: 1, to: .4 }, { value: FSA, from: 'totalism', min: .7, sign: 1, to: -.4 },
    { value: RH, from: 'retributivism', min: -1, max: -.5, to: .4 }, { value: RH, from: 'retributivism', min: .6, to: -.4 },
    { value: OB, from: 'Cosmopolitanism', min: .6, to: .4 }, { value: OB, from: 'ethnic_nationalism', min: .6, to: -.4 }, { value: OB, from: 'racial_nationalism', min: .5, to: -.4 },
    { value: RS, from: 'Cosmopolitanism', min: .6, to: -.4 }, { value: RS, from: 'ethnic_nationalism', min: .6, to: .4 }, { value: RS, from: 'cultural_nationalism', min: .7, to: .3 }, { value: RS, from: 'Isolationism', min: .6, to: .3 },
    { value: SO, from: 'demarchy', min: .5, to: .4 },
    { value: LD, from: 'digital_democracy', min: .6, to: .4 }, { value: LD, from: 'referendum_democracy', min: .6, to: .3 },
    { value: SE, from: 'secular_humanism', min: .6, to: .4 },
    { value: SE, from: 'religious_traditionalism', min: .7, to: -.4 }, { value: SE, from: 'theocracy', min: .7, to: -.4 },
    { value: SE, from: 'religious_authoritarianism', min: .7, to: -.4 }, { value: SE, from: 'religious_nationalism', min: .7, to: -.4 }
];

// ---------- checks of the table
const names = {}; Object.keys(VALUES).forEach(v => { names[v] = VALUES[v].name; });
const seen = new Set();
S.forEach(([label, value, score, text]) => {
    if (!names[value] || !(Math.abs(score) <= 1) || score === 0) throw new Error('bad stance: ' + label + ' ' + value);
    const key = label + '|' + value; if (seen.has(key)) throw new Error('twice: ' + key); seen.add(key);
    if (Math.abs(score) >= 0.5) {
        const end = '(' + (score < 0 ? 'against ' : '') + names[value] + ').';
        if (!text || !text.endsWith(end)) throw new Error('the sentence for ' + label + ' / ' + value + ' must end with ' + end);
    } else if (text) throw new Error('a stance under 0.5 has no sentence: ' + label + ' / ' + value);
});

function blockRange(src, name) {
    const s = src.indexOf('const ' + name + ' = {');
    if (s < 0) throw new Error('cannot find ' + name);
    return [s, src.indexOf('\n};', s)];
}
function addAfter(src, blockName, anchorStart, makeLine, what) {
    const [s, e] = blockRange(src, blockName);
    const at = src.indexOf(anchorStart, s);
    if (at < 0 || at > e) throw new Error('cannot find ' + what);
    const eol = src.indexOf('\n', at);
    const line = src.slice(at, eol);
    if (line.endsWith(',')) return src.slice(0, eol + 1) + makeLine(true) + src.slice(eol + 1);
    return src.slice(0, eol) + ',\n' + makeLine(false).replace(/\n$/, '') + src.slice(eol);
}

// ---------- data.js
const dataPath = path.join(root, 'data.js');
let src = fs.readFileSync(dataPath, 'utf8');
const load = text => { const c = { localStorage: { getItem() { return null; }, setItem() {} }, console }; vm.createContext(c); vm.runInContext(text.replace(/^const /gm, 'var '), c); return c; };
let ctx = load(src);
const hasPhilosophy = !!ctx.resultsMapping.philosophy;
const active = Object.keys(VALUES).filter(v => VALUES[v].cat !== 'philosophy' || hasPhilosophy);
if (!hasPhilosophy) console.log('No philosophy category in this data.js: Virtue Ethics, Skepticism and Relativism are skipped.');
const already = active.filter(v => Object.keys(ctx.resultsMapping).some(c => v in ctx.resultsMapping[c]));
if (already.length === active.length) {
    console.log('data.js already has all of these values');
} else if (already.length) {
    throw new Error('some of the values are already in data.js (' + already.join(', ') + '): nothing was changed');
} else {
    const sentenceStyle = (() => { let n = 0, t = 0; Object.keys(ctx.ideologyScores).forEach(l => { t++; if (/\([^)]*\)/.test(ctx.descriptions[l] || '')) n++; }); return n / t > 0.5; })();
    // 1. values in resultsMapping, per category
    active.forEach(v => {
        const [s, e] = blockRange(src, 'resultsMapping');
        const block = src.slice(s, e);
        const catAt = block.indexOf('    ' + q(VALUES[v].cat) + ': {');
        if (catAt < 0) throw new Error('no category ' + VALUES[v].cat + ' in resultsMapping');
        const close = block.indexOf('\n    }', catAt);
        const before = block.slice(0, close);
        const lastLineEnd = before.endsWith(',') ? '' : ',';
        src = src.slice(0, s) + before + lastLineEnd + '\n        ' + q(v) + ': ' + q(VALUES[v].name) + block.slice(close) + src.slice(e);
    });
    // 2. definitions and icon sources (after the mercantilism lines)
    active.slice().reverse().forEach(v => {
        src = addAfter(src, 'descriptions', '    "mercantilism": ', c => '    ' + q(v) + ': ' + q(VALUES[v].desc) + (c ? ',' : '') + '\n', 'the mercantilism definition');
        src = addAfter(src, 'iconSources', '    "mercantilism": ', c => '    ' + q(v) + ': "ai"' + (c ? ',' : '') + '\n', 'the mercantilism icon source');
    });
    // 3. stances and sentences
    ctx = load(src);
    const labelsHave = new Set(Object.keys(ctx.ideologyScores));
    const rows = S.filter(r => active.includes(r[1]) && (labelsHave.has(r[0]) || (console.log('  (skipped, no ideology called ' + r[0] + ')'), false)));
    const byLabel = {};
    rows.forEach(r => { (byLabel[r[0]] = byLabel[r[0]] || []).push([r[1], r[2], r[3]]); });
    // derived weak stances
    const stancesOf = label => Object.fromEntries((ctx.ideologyScores[label] || '').split('|').filter(Boolean).map(p => { const i = p.lastIndexOf(':'); return [p.slice(0, i), Number(p.slice(i + 1))]; }));
    let derived = 0;
    Object.keys(ctx.ideologyScores).forEach(label => {
        const st = stancesOf(label);
        DERIVE.forEach(d => {
            if (!active.includes(d.value)) return;
            const x = st[d.from]; if (x === undefined) return;
            const ok = d.max !== undefined ? (x >= d.min && x <= d.max) : (d.sign === -1 ? x <= -Math.abs(d.min) : x >= d.min);
            if (!ok) return;
            const list = (byLabel[label] = byLabel[label] || []);
            if (list.some(r => r[0] === d.value)) return;
            list.push([d.value, d.to, undefined]); derived++;
        });
    });
    const [ss, se] = blockRange(src, 'ideologyScores');
    let sblock = src.slice(ss, se);
    const lead0 = (sblock.match(/:0\./g) || []).length > (sblock.match(/:-?\.\d/g) || []).length;
    const fmt = x => (x < 0 ? '-' : '') + (lead0 ? String(Math.abs(x)) : String(Math.abs(x)).replace(/^0\./, '.'));
    Object.keys(byLabel).forEach(label => {
        const re = new RegExp('^(    ' + esc(q(label)) + ': ")([^"\\n]*)(")', 'm');
        const m = sblock.match(re);
        if (!m) return;
        const add = byLabel[label].map(([value, score]) => '|' + value + ':' + fmt(score)).join('');
        sblock = sblock.replace(re, (all, a, b, c) => a + b + add + c);
    });
    src = src.slice(0, ss) + sblock + src.slice(se);
    if (sentenceStyle) {
        const [ds, de] = blockRange(src, 'descriptions');
        let dblock = src.slice(ds, de);
        Object.keys(byLabel).forEach(label => {
            const sentences = byLabel[label].filter(r => r[2]).map(r => r[2]);
            if (!sentences.length) return;
            const re = new RegExp('^(    ' + esc(q(label)) + ': )("(?:[^"\\\\\\n]|\\\\.)*")(,?)$', 'm');
            const m = dblock.match(re);
            if (!m) throw new Error('no definition for ' + label);
            dblock = dblock.replace(re, (all, a, b, c) => a + q(JSON.parse(b) + ' ' + sentences.join(' ')) + c);
        });
        src = src.slice(0, ds) + dblock + src.slice(de);
    } else console.log('The definitions in this data.js have no bracketed names, so no sentences were added to them.');
    fs.writeFileSync(dataPath, src);
    console.log('data.js updated: ' + active.length + ' values, ' + Object.keys(byLabel).length + ' ideologies (' + rows.length + ' chosen stances, ' + derived + ' derived)');
}

// ---------- questions_tree.json
const treePath = path.join(root, 'questions_tree.json');
const rawTree = fs.readFileSync(treePath, 'utf8');
const im = rawTree.match(/^\{\r?\n( +)"/);
const tree = JSON.parse(rawTree);
const node = (cat, id) => { const n = (tree[cat] || []).find(x => x.id === id); if (!n) throw new Error('missing question ' + id + ' in ' + cat); return n; };
const leaf = (cat, id) => { if (!tree[cat].some(x => x.id === id)) tree[cat].push({ id }); };
let added = 0;
QUIZ.forEach(item => {
    const n = node(item.cat, item.node);
    if (!n.options.some(o => o.next === item.value)) {
        const opt = { text: item.text, next: item.value };
        const at = item.before ? n.options.findIndex(o => o.next === item.before) : -1;
        if (at >= 0) n.options.splice(at, 0, opt); else n.options.push(opt);
        added++;
    }
    leaf(item.cat, item.value);
});
{
    const n1 = node('nation', 'n1');
    if (!n1.options.some(o => o.next === 'n_borders')) { n1.options.push(BORDERS_OPTION); added++; }
    if (!tree.nation.some(x => x.id === 'n_borders')) {
        const at = tree.nation.findIndex(x => x.id === 'n_wider');
        tree.nation.splice(at + 1, 0, BORDERS_NODE);
    }
    leaf('nation', OB); leaf('nation', RS);
}
if (hasPhilosophy && tree.philosophy) {
    PHILOSOPHY_QUIZ.forEach(item => {
        const n = tree.philosophy.find(x => x.id === item.node) || tree.philosophy.find(x => x.id === 'p1');
        if (!n) throw new Error('no philosophy question to add to');
        if (!n.options.some(o => o.next === item.value)) { n.options.push({ text: item.text, next: item.value }); added++; }
        leaf('philosophy', item.value);
    });
} else if (hasPhilosophy) console.log('questions_tree.json has no philosophy category: the three philosophy values have no question yet.');
fs.writeFileSync(treePath, JSON.stringify(tree, null, im ? im[1].length : 0) + (rawTree.endsWith('\n') ? '\n' : ''));
console.log('questions_tree.json updated: ' + added + ' options added');

// ---------- ideology_scores.json
ctx = load(fs.readFileSync(dataPath, 'utf8'));
const jsonPath = path.join(root, 'ideology_scores.json');
const rawJson = fs.readFileSync(jsonPath, 'utf8');
const jm = rawJson.match(/^\{\r?\n( +)"/);
const copy = JSON.parse(rawJson);
let changed = 0;
Object.keys(ctx.ideologyScores).forEach(label => {
    if (!copy[label]) return;
    let touched = false;
    if (copy[label].s !== ctx.ideologyScores[label]) { copy[label].s = ctx.ideologyScores[label]; touched = true; }
    if ('d' in copy[label] && copy[label].d !== ctx.descriptions[label]) { copy[label].d = ctx.descriptions[label]; touched = true; }
    if (touched) changed++;
});
fs.writeFileSync(jsonPath, JSON.stringify(copy, null, jm ? jm[1].length : 0) + (rawJson.endsWith('\n') ? '\n' : ''));
console.log('ideology_scores.json updated: ' + changed + ' ideologies');
