// The coaching method: what is checked, what counts as good, and why.
//
// `reference` is what a source reports. `good` is the range this app accepts.
// Where `good` is not taken straight from a study, `basis` says 'judgement',
// and the interface tells the person so.

export const SOURCES = {
  reeser: { title: 'Upper limb biomechanics during the volleyball serve and spike', by: 'Reeser et al., Sports Health, 2010', url: 'https://pubmed.ncbi.nlm.nih.gov/23015961/' },
  fuchs: { title: 'Spike jump biomechanics in male versus female elite volleyball players', by: 'Fuchs et al., Journal of Sports Sciences, 2019', url: 'https://www.tandfonline.com/doi/full/10.1080/02640414.2019.1639437' },
  serrien: { title: 'A motion analysis in the volleyball spike, part 1: three-dimensional kinematics and performance', by: 'Serrien et al., International Journal of Human Movement and Sports Sciences, 2016', url: 'https://www.hrpub.org/download/20160930/SAJ3-19907336.pdf' },
  giatsis: { title: 'Spike arm swing techniques of Olympic volleyball players, 1984 to 2021', by: 'Giatsis and Tilp, Journal of Sports Science and Medicine, 2022', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9459771' },
  tilp: { title: 'The influence of sand surface on the kinematics of volleyball spike jumps', by: 'Tilp, Wagner and Müller', url: 'https://ojs.ub.uni-konstanz.de/cpa/article/view/3419' },
  xu: { title: 'Single-leg landings following a volleyball spike may increase the risk of ACL injury', by: 'Xu et al., Applied Sciences, 2021', url: 'https://doi.org/10.3390/app11010130' },
  usav: { title: 'How can I spike harder?', by: 'USA Volleyball', url: 'https://usavolleyball.org/resource/how-can-i-spike-harder/' },
  usavBeach: { title: 'Five ways to better your beach game', by: 'USA Volleyball', url: 'https://usavolleyball.org/resource/five-ways-to-better-your-beach-game/' },
  avp: { title: 'Hitting in beach volleyball 101', by: 'AVP', url: 'https://avp.com/news/hitting-in-beach-volleyball-101/' },
  aocErrors: { title: '7 common hitting approach errors and how to fix them', by: 'The Art of Coaching Volleyball', url: 'https://www.theartofcoachingvolleyball.com/7-common-hitting-approach-errors-and-how-to-fix-them/' },
  aocTeach: { title: 'Teaching spiking to beginners and intermediates', by: 'The Art of Coaching Volleyball', url: 'https://www.theartofcoachingvolleyball.com/teaching-spiking-to-beginnersintermediates/' },
  insider: { title: 'Swing mechanics: getting into the swing of things', by: 'Coaches Insider', url: 'https://coachesinsider.com/volleyball/swing-mechanics-getting-into-the-swing-of-things-article' },
  forman: { title: 'Volleyball arm swing: understanding and coaching it', by: 'John Forman, Coaching Volleyball', url: 'https://coachingvb.com/volleyball-arm-swing-understanding-coaching-it/' },
  bab: { title: 'How to spike a volleyball: a step by step explanation of hitting technique', by: 'Better at Beach', url: 'https://www.betteratbeach.com/blog/arm-swing-mechanics-spiking-volleyball-gain-more-power' },
  babDrills: { title: '12 beach volleyball spiking tips and 27 hitting drills', by: 'Better at Beach', url: 'https://www.betteratbeach.com/blog/volleyballdrillsforspikingavolleyball' },
};

export const PHASES = [
  ['jump', 'Plant and jump'], ['load', 'Arm load'], ['contact', 'Contact'],
  ['finish', 'Follow-through'], ['landing', 'Landing'],
];

const deg = (v) => `${Math.round(v)}°`;
const pct = (v) => `${Math.round(v)}%`;
const ANY = { side: 0.8, behind: 0.8, front: 0.8, diagonal: 0.8 };

// good: [low, high]. soft: how far outside the range before a check scores zero.
// views: how well each camera angle shows it, from 0 to 1.
export const CHECKS = [
  {
    id: 'backswing', phase: 'jump', name: 'Arms swing back', good: [65, 130], soft: 40, weight: 0.8, format: deg,
    views: { side: 1, diagonal: 0.5 }, scale: [0, 140], basis: 'judgement',
    measures: 'How far your upper arm goes behind your trunk before you jump.',
    reference: 'Trained players averaged about 82° to 96° behind the trunk.', sources: ['fuchs', 'insider'],
    low: { issue: 'Your arms do not swing back far enough', cue: 'Long arms, hands to the back wall, then throw both up.', why: 'The backswing gives your arms room to speed up and lift you off the ground.' },
    drills: ['slowClose', 'airSwing'],
  },
  {
    id: 'trunkLean', phase: 'jump', name: 'Chest lean at the plant', good: [20, 48], soft: 20, weight: 0.6, format: deg,
    views: { side: 1, diagonal: 0.4 }, scale: [-10, 80], basis: 'judgement',
    measures: 'The most your trunk leans forward from upright before take-off.',
    reference: 'Trained players averaged 33° to 38°.', sources: ['fuchs', 'bab'],
    low: { issue: 'You stay too upright going into the jump', cue: 'Chest over knees as your arms go back.', why: 'Lowering the chest loads your hips and leaves room for a full arm swing.' },
    high: { issue: 'You fold too far forward going into the jump', cue: 'Sit into your hips and keep your eyes up.', why: 'Leaning too far takes the load off your glutes and costs jump height.' },
    drills: ['slowClose', 'feetToBall'],
  },
  {
    id: 'kneeBend', phase: 'jump', name: 'Knee bend at the plant', good: [80, 118], soft: 32, weight: 1, format: deg,
    views: { side: 1, diagonal: 0.6 }, scale: [50, 180], basis: 'judgement',
    measures: 'The smallest angle at the knee on your hitting-arm side. A straight leg is 180°.',
    reference: 'Trained players averaged 90° to 96° on the hitting-arm side.', sources: ['fuchs', 'aocErrors'],
    beach: 'Sand gives way, so the push off is slower and joint angles differ from indoors. Read this one loosely on the beach.', beachSource: 'tilp', beachSoft: 1.4,
    low: { issue: 'You sink too deep before you jump', cue: 'Quick, low, then up. Do not sit.', why: 'A very deep bend takes longer to come out of and slows the jump.' },
    high: { issue: 'You jump from legs that are too straight', cue: 'Make the second-to-last step long and low, then close fast.', why: 'More bend gives your legs more distance to push through.' },
    drills: ['slowClose', 'feetToBall'],
  },
  {
    id: 'offArm', phase: 'load', name: 'Non-hitting arm up', good: [0.2, 2], soft: 0.7, weight: 0.8, format: (v) => `${v >= 0 ? pct(v * 100) + ' above' : pct(-v * 100) + ' below'}`,
    views: ANY, scale: [-1, 1.4], basis: 'judgement',
    measures: 'How far the other hand is above its shoulder halfway between take-off and contact, as a share of your torso length.',
    reference: 'Coaches teach the other arm pointing up at the ball, then pulling down as you swing.', sources: ['aocTeach', 'insider'],
    low: { issue: 'Your non-hitting arm stays low', cue: 'Point at the ball, then pull that hand to your chest.', why: 'Lifting it opens your shoulders, and pulling it down starts your body turning into the ball.' },
    drills: ['airSwing', 'throwing'],
  },
  {
    id: 'armLoad', phase: 'load', name: 'Elbow bends to load', good: [35, 110], soft: 45, weight: 1, format: deg,
    views: { side: 0.9, behind: 0.8, front: 0.7, diagonal: 0.9 }, scale: [20, 180], basis: 'judgement',
    measures: 'The smallest angle at your hitting elbow between take-off and contact.',
    reference: 'One coaching model teaches about 90°. Olympic players use five different arm paths, so elbow height is not scored.', sources: ['aocTeach', 'giatsis'],
    high: { issue: 'Your hitting arm stays too straight before the swing', cue: 'Draw the bow, then let the elbow lead.', why: 'A bent arm can whip through. A straight one has to be pushed.' },
    drills: ['tennisBall', 'throwing'],
  },
  {
    id: 'contactElbow', phase: 'contact', name: 'Long arm at contact', good: [136, 180], soft: 35, weight: 1.3, format: deg,
    views: { side: 0.85, behind: 1, front: 0.9, diagonal: 0.9 }, scale: [80, 180], basis: 'study',
    measures: 'The angle at your hitting elbow at contact. A straight arm is 180°.',
    reference: 'College players averaged about 146°, give or take 10°. Top players were straighter than juniors just before contact.', sources: ['reeser', 'serrien'],
    low: { issue: 'Your elbow is still bent when you hit the ball', cue: 'Reach up and hit it at the top of your reach.', why: 'A longer arm contacts higher and moves the hand faster.' },
    drills: ['wallOver', 'visionToss'],
  },
  {
    id: 'contactShoulder', phase: 'contact', name: 'Upper arm height at contact', good: [115, 152], soft: 32, weight: 1.1, format: deg,
    views: { behind: 1, front: 0.9, diagonal: 0.5 }, scale: [60, 180], basis: 'study',
    measures: 'The angle between your trunk and your upper arm at contact. Arm by your side is 0°.',
    reference: 'College players averaged about 130°, give or take 8°.', sources: ['reeser', 'forman'],
    low: { issue: 'Your upper arm is low at contact', cue: 'Get your feet to the ball so you can hit it above your shoulder.', why: 'A low arm usually means the ball was too far away or you were late, more than a bad swing.' },
    high: { issue: 'Your upper arm is too upright at contact', cue: 'Hit it just outside your hitting shoulder, not over your head.', why: 'Good hitters reach high by tilting the trunk, with the upper arm in line with the shoulders.' },
    drills: ['feetToBall', 'throwing'],
  },
  {
    id: 'contactFront', phase: 'contact', name: 'Ball in front of the shoulder', good: [0, 0.75], soft: 0.6, weight: 1.2, format: (v) => `${pct(Math.abs(v) * 100)} ${v >= 0 ? 'in front' : 'behind'}`,
    views: { side: 1, diagonal: 0.4 }, scale: [-0.8, 1.3], basis: 'judgement',
    measures: 'How far your hand is in front of your hitting shoulder at contact, as a share of your torso length.',
    reference: 'USA Volleyball teaches contact in front of the hitting shoulder. Too far forward loses net clearance, too far back loses power.', sources: ['usav', 'aocErrors'],
    low: { issue: 'You hit the ball behind your shoulder', cue: 'Wait, then go. Keep the ball in front of you.', why: 'Reaching back costs power and makes you arch your lower back.' },
    high: { issue: 'The ball is too far in front of you', cue: 'Get your last two steps closer to the ball.', why: 'Reaching forward drops your contact point and sends balls into the net.' },
    drills: ['feetToBall', 'liveSets'],
  },
  {
    id: 'jumpTiming', phase: 'contact', name: 'Contact near the top of the jump', good: [-5, 18], soft: 45, weight: 1, format: (v) => `${pct(Math.max(0, v))} below peak`,
    views: ANY, scale: [-5, 100], basis: 'judgement',
    measures: 'How far your hips are below their highest point at contact, as a share of your jump.',
    reference: 'Coaches teach contact at the highest point of the jump, on the way up or at the top.', sources: ['insider', 'babDrills'],
    high: { issue: 'You are not at the top of your jump at contact', cue: 'Hit it on the way up or at the top. Do not hang and wait.', why: 'Every bit below the peak is height you jumped for and did not use.' },
    drills: ['liveSets', 'threeMeter'],
  },
  {
    id: 'followThrough', phase: 'finish', name: 'Full follow-through', good: [0.6, 2], soft: 0.6, weight: 0.8, format: (v) => `${pct(Math.max(0, v) * 100)} of the way down`,
    views: ANY, scale: [-0.5, 1.4], basis: 'judgement',
    measures: 'How far your hitting hand travels down from your shoulders toward your hips after contact.',
    reference: 'USA Volleyball teaches letting the arm slow down near the waist. Stop short only when the ball is tight to the net.', sources: ['usav', 'forman', 'insider'],
    low: { issue: 'You cut your swing short', cue: 'Hand to the opposite pocket.', why: 'Stopping the arm early slows it before contact and loads the shoulder.' },
    drills: ['wallSpeed', 'throwing'],
  },
  {
    id: 'landingKnee', phase: 'landing', name: 'Soft knees on landing', good: [60, 135], soft: 30, weight: 1.2, format: deg,
    views: { side: 1, diagonal: 0.7 }, scale: [60, 180], basis: 'judgement',
    measures: 'The most your stiffer knee bends after you land. A straight leg is 180°.',
    reference: 'A study of spike landings advises bending more at the hips and knees. It does not give a target angle.', sources: ['xu'],
    high: { issue: 'You land with stiff legs', cue: 'Land quietly and sink.', why: 'Bending the knees and hips spreads out the landing force.' },
    drills: ['stickLanding', 'slowClose'],
  },
  {
    id: 'landingFeet', phase: 'landing', name: 'Two-foot landing', good: [0, 70], soft: 110, weight: 1.1, format: (v) => `${Math.round(v)} ms apart`,
    views: ANY, scale: [0, 250], basis: 'judgement',
    measures: 'The time between your first and second foot touching down.',
    reference: 'Landing on one leg gave about 14° less knee bend and more impact. Some coaches accept it when it is controlled.', sources: ['xu', 'forman'],
    high: { issue: 'You land on one foot first', cue: 'Finish balanced, both feet under your hips.', why: 'One leg takes most of the force, which may raise knee injury risk.' },
    drills: ['stickLanding', 'feetToBall'],
  },
];

// Steps come from the linked source unless `own` is set. Amounts are this app's suggestion.
export const DRILLS = {
  slowClose: { name: 'Slow-motion step close', where: 'No ball', dose: '3 sets of 5', source: 'aocTeach', steps: ['Stand on the foot opposite your hitting arm, other foot lifted behind you.', 'Take your last two steps in slow motion, then jump off both feet.', 'Swing both arms back, then up together. Add speed once the rhythm feels right.'] },
  airSwing: { name: 'Point, lead, whip', where: 'No ball', dose: '3 sets of 8', source: 'aocTeach', steps: ['Set your hitting arm up and back with the elbow bent. Point the other hand at an imaginary ball.', 'Start the swing with your elbow leading and bring the other hand down to your chest.', 'Reach, then whip the hand through.'] },
  throwing: { name: 'Overhand throws', where: 'Any small ball', dose: '3 sets of 10', source: 'forman', steps: ['Throw a ball overhand to a partner or a wall.', 'Let your trunk turn first and pull the arm through.', 'Let the arm finish. Do not stop it.'] },
  tennisBall: { name: 'Tennis ball arm path', where: 'At a wall', dose: '3 sets of 8', source: 'babDrills', steps: ['Hold a tennis ball and move slowly through each position of your swing, facing a wall.', 'Pause with the arm drawn back like a bow.', 'Let the elbow come through before the hand, then throw into the wall.'] },
  wallOver: { name: 'Hit over a line on the wall', where: 'At a wall', dose: '3 sets of 10', source: 'usav', steps: ['Mark a line on a wall at 7\'4" to 8\'0".', 'Hit the ball over the line with a fully extended arm.', 'Catch the rebound, reset and repeat. Do not bang the ball down.'] },
  visionToss: { name: 'Self-toss to a target', where: 'With a partner', dose: '3 sets of 6', source: 'babDrills', steps: ['Toss the ball well above antenna height and track it.', 'Look for your partner\'s open hand.', 'Snap the ball to that hand from the top of your reach.'] },
  feetToBall: { name: 'Feet to the ball', where: 'On court', dose: '3 sets of 6', source: 'babDrills', steps: ['Mark three take-off spots.', 'Have a partner vary the toss. Change your last two steps to reach the right spot.', 'Land where you took off.'] },
  liveSets: { name: 'Pass, set, hit', where: 'On court', dose: '4 sets of 5', source: 'usav', steps: ['Pass to a teammate and hit their set, not a toss.', 'Watch the ball leave the setter\'s hands before you commit to your approach.', 'Time your jump so the ball falls in front of your hitting shoulder.'] },
  threeMeter: { name: 'Hit from the 3-meter line', where: 'On court', dose: '3 sets of 6', source: 'usav', steps: ['Start with a high ball, about 2 meters above the net, at the 3-meter line.', 'Hit with a full swing at the top of your jump.', 'Move closer to the net over several weeks.'] },
  wallSpeed: { name: 'Wall speed swings', where: 'At a wall', dose: '3 sets of 8', source: 'usav', steps: ['Stand a few steps from a wall with no target.', 'Swing as fast as you can with a loose shoulder.', 'Let the arm slow down on its own near your waist.'] },
  stickLanding: { name: 'Stick the landing', where: 'No ball', dose: '3 sets of 5', source: 'xu', own: true, steps: ['Take a full approach and air swing.', 'Land on both feet, hips back, and sink into your knees.', 'Hold still for two seconds. If you wobble, jump lower and try again.'] },
};
