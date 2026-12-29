// Word banks and questions. Plain data, shipped only to the server.
import type { IconId } from './types';

export const MAJORITY: { q: string; a: string[] }[] = [
  { q: 'Best getaway vehicle?', a: ['Taxi', 'Ice-cream van', 'Hearse', 'Tandem bike'] },
  { q: 'Where do you hide the loot?', a: ['Under the mattress', 'In the freezer', 'Inside a fish tank', 'At grandma\'s'] },
  { q: 'Best alibi?', a: ['I was at the gym', 'I was asleep', 'I was at church', 'I was with your mother'] },
  { q: 'Most suspicious snack?', a: ['Raisins', 'Olives', 'Black liquorice', 'Pickled eggs'] },
  { q: 'Pick a disguise', a: ['Fake moustache', 'Big sunglasses', 'Wig', 'Hi-vis vest'] },
  { q: 'Who would you trust with $1,000?', a: ['A priest', 'A lawyer', 'A toddler', 'A golden retriever'] },
  { q: 'Worst heist partner?', a: ['A mime', 'A magician', 'A clown', 'A tour guide'] },
  { q: 'What do you steal first?', a: ['The painting', 'The diamond', 'The cash', 'The guard\'s sandwich'] },
  { q: 'Best place to meet an informant?', a: ['Car park', 'Aquarium', 'Laundrette', 'Karaoke bar'] },
  { q: 'Pick a lucky number', a: ['3', '7', '13', '42'] },
  { q: 'Which con works best?', a: ['Fake charity', 'Prince with an inheritance', 'Timeshare', 'Psychic hotline'] },
  { q: 'Pick a colour', a: ['Red', 'Blue', 'Gold', 'Black'] },
  { q: 'Most villainous pet?', a: ['White cat', 'Parrot', 'Piranha', 'Goose'] },
  { q: 'What gives a liar away?', a: ['Eyes', 'Hands', 'Voice', 'Too much detail'] },
];

export const MINORITY: [string, string][] = [
  ['Heads', 'Tails'], ['Red pill', 'Blue pill'], ['Cats', 'Dogs'], ['Left door', 'Right door'], ['Day heist', 'Night heist'],
  ['Cash', 'Diamonds'], ['Fight', 'Flight'], ['Tea', 'Coffee'], ['Sweet', 'Savoury'], ['Mountains', 'Beach'], ['Pirates', 'Ninjas'], ['Early bird', 'Night owl'],
];

export const BINARY: { q: string; a: [string, string] }[] = [
  { q: 'Would you rather rob a bank or a casino?', a: ['Bank', 'Casino'] },
  { q: 'Pineapple on pizza?', a: ['Yes', 'Never'] },
  { q: 'Would you rather be rich or famous?', a: ['Rich', 'Famous'] },
  { q: 'Is a hot dog a sandwich?', a: ['Sandwich', 'Not a sandwich'] },
  { q: 'Would you rat out your best friend for $1 million?', a: ['Yes', 'No'] },
  { q: 'Do you believe in ghosts?', a: ['Believer', 'Sceptic'] },
  { q: 'Would you rather fly or be invisible?', a: ['Fly', 'Invisible'] },
  { q: 'Toilet roll: over or under?', a: ['Over', 'Under'] },
  { q: 'Are you a good liar?', a: ['Yes', 'No'] },
  { q: 'Would you open the mystery box?', a: ['Open it', 'Walk away'] },
];

export const DRAW_WORDS = [
  'Bank robber', 'Getaway car', 'Lie detector', 'Treasure chest', 'Handcuffs', 'Crystal ball', 'Briefcase', 'Moustache', 'Magician',
  'Pickpocket', 'Spy', 'Ransom note', 'Safe', 'Poker', 'Slot machine', 'Fingerprint', 'Detective', 'Disguise', 'Pirate', 'Vampire',
  'Snake oil', 'Gold bar', 'Fortune teller', 'Lighthouse', 'Volcano', 'Submarine', 'Penguin', 'Haunted house', 'Rollercoaster', 'Telephone',
  'Mermaid', 'Dragon', 'Astronaut', 'Snowman', 'Robot', 'Castle', 'Pizza', 'Octopus', 'Giraffe', 'Tornado', 'Unicorn', 'Ninja',
  'Hot air balloon', 'Lottery ticket', 'Jail cell', 'Mask', 'Diamond', 'Ghost', 'Rocket', 'Cactus', 'Sandcastle', 'Dinosaur',
];

export const CATEGORIES: { cat: string; words: string[] }[] = [
  { cat: 'Places', words: ['Casino', 'Prison', 'Airport', 'Hospital', 'Museum', 'Beach', 'Library', 'Zoo'] },
  { cat: 'Jobs', words: ['Dentist', 'Pilot', 'Chef', 'Lawyer', 'Plumber', 'Magician', 'Firefighter', 'Detective'] },
  { cat: 'Animals', words: ['Shark', 'Owl', 'Kangaroo', 'Penguin', 'Snake', 'Elephant', 'Spider', 'Flamingo'] },
  { cat: 'Food', words: ['Sushi', 'Spaghetti', 'Taco', 'Croissant', 'Curry', 'Burger', 'Pancake', 'Popcorn'] },
  { cat: 'Movies & TV', words: ['Titanic', 'Jaws', 'Shrek', 'Frozen', 'Batman', 'Star Wars', 'Toy Story', 'Jurassic Park'] },
  { cat: 'Sports', words: ['Boxing', 'Golf', 'Tennis', 'Surfing', 'Bowling', 'Fencing', 'Skiing', 'Darts'] },
  { cat: 'Things at a party', words: ['Balloon', 'Cake', 'Piñata', 'Karaoke', 'Confetti', 'Disco ball', 'Punch bowl', 'Fireworks'] },
  { cat: 'Heist gear', words: ['Crowbar', 'Rope', 'Night vision', 'Ski mask', 'Blueprint', 'Drill', 'Walkie-talkie', 'Grappling hook'] },
  { cat: 'Holidays', words: ['Halloween', 'Christmas', 'New Year', 'Easter', 'Valentine\'s', 'Birthday', 'Wedding', 'Graduation'] },
];

export const FACTS: { q: string; a: number; max: number }[] = [
  { q: 'How many keys are on a standard piano?', a: 88, max: 500 },
  { q: 'How many bones are in an adult human body?', a: 206, max: 1000 },
  { q: 'In what year was the first iPhone released?', a: 2007, max: 2030 },
  { q: 'How many member states does the United Nations have?', a: 193, max: 500 },
  { q: 'How many minutes are in a week?', a: 10080, max: 50000 },
  { q: 'At what temperature does water boil in Fahrenheit?', a: 212, max: 1000 },
  { q: 'How many hearts does an octopus have?', a: 3, max: 20 },
  { q: 'How many cards are in a deck with both jokers?', a: 54, max: 200 },
  { q: 'How many teeth does an adult human usually have?', a: 32, max: 100 },
  { q: 'How many elements are on the periodic table?', a: 118, max: 500 },
  { q: 'In what year did the Berlin Wall fall?', a: 1989, max: 2030 },
  { q: 'In what year did humans first land on the Moon?', a: 1969, max: 2030 },
  { q: 'How many seconds are in a day?', a: 86400, max: 200000 },
  { q: 'How tall is Mount Everest, in metres?', a: 8849, max: 20000 },
  { q: 'How many bones are in one human hand?', a: 27, max: 100 },
  { q: 'How many legs does a lobster have?', a: 10, max: 50 },
  { q: 'How many Earth days is one year on Mars?', a: 687, max: 2000 },
  { q: 'What is a perfect score in ten-pin bowling?', a: 300, max: 1000 },
  { q: 'How many coloured stickers are on a classic Rubik\'s Cube?', a: 54, max: 200 },
  { q: 'How many countries are in the European Union?', a: 27, max: 100 },
  { q: 'How many squares are on a chessboard?', a: 64, max: 300 },
  { q: 'How many players does a rugby union side have on the pitch?', a: 15, max: 50 },
  { q: 'How long is a marathon, in whole kilometres?', a: 42, max: 200 },
  { q: 'How many years did the Hundred Years\' War actually last?', a: 116, max: 300 },
];

export const WORDS_DEFS: { word: string; def: string }[] = [
  { word: 'Defenestration', def: 'Throwing someone out of a window' },
  { word: 'Petrichor', def: 'The earthy smell after rain' },
  { word: 'Borborygmus', def: 'A rumbling noise in the stomach' },
  { word: 'Snollygoster', def: 'A shrewd, unprincipled person' },
  { word: 'Absquatulate', def: 'To leave abruptly' },
  { word: 'Bumfuzzle', def: 'To confuse or fluster' },
  { word: 'Gardyloo', def: 'A warning shout before throwing slops out of a window' },
  { word: 'Ultracrepidarian', def: 'Someone who gives opinions beyond their knowledge' },
  { word: 'Pandiculation', def: 'Stretching and yawning at the same time' },
  { word: 'Phosphenes', def: 'The lights you see when you rub your closed eyes' },
  { word: 'Hornswoggle', def: 'To swindle or cheat' },
  { word: 'Flibbertigibbet', def: 'A frivolous, flighty person' },
  { word: 'Taradiddle', def: 'A petty lie' },
  { word: 'Mumpsimus', def: 'Stubbornly sticking to a habit even after it is shown to be wrong' },
  { word: 'Agelast', def: 'A person who never laughs' },
  { word: 'Apricity', def: 'The warmth of the sun in winter' },
  { word: 'Groak', def: 'To stare at someone eating, hoping they will share' },
  { word: 'Zugzwang', def: 'A position where any move you make makes things worse' },
  { word: 'Snickersnee', def: 'A large knife' },
  { word: 'Kakorrhaphiophobia', def: 'An abnormal fear of failure' },
  { word: 'Callithump', def: 'A noisy, boisterous parade' },
  { word: 'Collywobbles', def: 'Butterflies in the stomach from nerves' },
  { word: 'Lollygag', def: 'To dawdle or waste time' },
  { word: 'Quockerwodger', def: 'A wooden puppet on strings, or a politician controlled by someone else' },
];

export const SCALES: { theme: string; low: string; high: string }[] = [
  { theme: 'How good is it as a getaway vehicle?', low: 'Shopping trolley', high: 'Helicopter' },
  { theme: 'How scary would it be as a security guard?', low: 'Hamster', high: 'Bear' },
  { theme: 'How suspicious is it to bring to an airport?', low: 'Paperback book', high: 'Live crocodile' },
  { theme: 'How valuable would it be to steal?', low: 'Used napkin', high: 'Crown jewels' },
  { theme: 'How awkward to say on a first date?', low: 'Nice weather', high: 'Marry me' },
  { theme: 'How believable is it as an excuse for being late?', low: 'Aliens', high: 'Traffic' },
  { theme: 'How much would you pay for it?', low: 'Free sample', high: 'A house' },
  { theme: 'How dangerous is it to pet?', low: 'Kitten', high: 'Tiger' },
  { theme: 'How fancy is it as a dinner?', low: 'Cold beans', high: 'Caviar banquet' },
  { theme: 'How good would it be as a superpower?', low: 'Warm hands', high: 'Time travel' },
];

export const ALIBI: { q: string; a: string[] }[] = [
  { q: 'Where were you last night?', a: ['At the casino', 'At home', 'At the docks', 'At a karaoke bar'] },
  { q: 'What did you eat?', a: ['Pizza', 'Sushi', 'Burgers', 'Nothing'] },
  { q: 'What time did you leave?', a: ['Before 10', 'Around midnight', 'After 2', 'We never left'] },
  { q: 'How did you get there?', a: ['Taxi', 'On foot', 'Stolen car', 'Bus'] },
  { q: 'Who else was there?', a: ['Nobody', 'A clown', 'Your cousin', 'The mayor'] },
  { q: 'What were you wearing?', a: ['A suit', 'Pyjamas', 'All black', 'Fancy dress'] },
  { q: 'What was the weather like?', a: ['Pouring rain', 'Clear sky', 'Foggy', 'Snowing'] },
  { q: 'What music was playing?', a: ['Jazz', 'Disco', 'Heavy metal', 'Silence'] },
  { q: 'What did you drink?', a: ['Champagne', 'Water', 'Milk', 'Something green'] },
  { q: 'Who paid?', a: ['Me', 'My partner', 'We split it', 'We ran'] },
];

export const LOOT: { label: string; worth: number; icon: IconId }[] = [
  { label: 'Gold Bar', worth: 150, icon: 'coin' },
  { label: 'Diamond', worth: 120, icon: 'star' },
  { label: 'Cash Stack', worth: 60, icon: 'case' },
  { label: 'Fake Watch', worth: 0, icon: 'clock' },
  { label: 'Old Socks', worth: 0, icon: 'suit' },
  { label: 'Counterfeit Bills', worth: -60, icon: 'envelope' },
  { label: 'Hot Goods', worth: -120, icon: 'bomb' },
];

export const MYSTERY = ['Mystery Briefcase', 'Sealed Painting', '"Genuine" Rolex', 'Deed to a Swamp', 'Locked Safe', 'Signed Football', 'Antique Vase', 'Crate of Unknown Origin'];
export const STOCKS = ['CrookCoin', 'Snake Oil Inc', 'Brooklyn Bridge Co', 'Moonshine Mining', 'Ponzi Partners', 'Lucky Llama Ltd'];
export const SPOTS: { label: string; icon: IconId }[] = [
  { label: 'Docks', icon: 'map' }, { label: 'Casino', icon: 'dice' }, { label: 'Diner', icon: 'cup' },
  { label: 'Rooftop', icon: 'star' }, { label: 'Alley', icon: 'knife' }, { label: 'Station', icon: 'clock' },
  { label: 'Pier', icon: 'map' }, { label: 'Night Club', icon: 'bolt' }, { label: 'Motel', icon: 'key' },
];
export const SYMBOLS: { label: string; icon: IconId }[] = [
  { label: 'Diamond', icon: 'star' }, { label: 'Key', icon: 'key' }, { label: 'Crown', icon: 'crown' },
  { label: 'Skull', icon: 'skull' }, { label: 'Dice', icon: 'dice' }, { label: 'Mask', icon: 'mask' },
];
export const SUITS = { hat: ['Fedora', 'Top hat', 'Beret'], tie: ['Red tie', 'Blue tie', 'Gold tie'], eyes: ['Shades', 'Monocle', 'No glasses'] };
