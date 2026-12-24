// The built-in quizzes. Keep facts that will not go out of date (no current
// records or office holders). `npm run check` validates them.
//   questions  [text, correct, wrong, wrong, wrong]  (answers get shuffled)
//   numbers    [text, value, how far off still scores]
//   orders     [text, first, second, third, fourth]  (given in the right order)
'use strict';

const PACKS = [
  {
    id: 'warmup', title: 'Brain Warm-up', icon: '☀️', blurb: 'A bit of everything, to get going.',
    questions: [
      ['How many days are there in a leap year?', '366', '365', '364', '367'],
      ['Which colour do you get by mixing blue and yellow paint?', 'Green', 'Purple', 'Orange', 'Brown'],
      ['How many sides does a hexagon have?', '6', '5', '7', '8'],
      ['What do bees make?', 'Honey', 'Silk', 'Milk', 'Glue'],
      ['Which is the largest ocean on Earth?', 'Pacific', 'Atlantic', 'Indian', 'Arctic'],
      ['How many strings does a violin have?', '4', '5', '6', '3'],
      ['Which month has the fewest days?', 'February', 'April', 'June', 'November'],
      ['A tomato is, to a botanist, a fruit.', 'True', 'False'],
      ['Which chess piece moves in an L shape?', 'Knight', 'Bishop', 'Rook', 'Queen'],
      ['How many letters are in the English alphabet?', '26', '24', '25', '28'],
      ['What is frozen water called?', 'Ice', 'Steam', 'Mist', 'Lava'],
      ['How many colours are usually named in a rainbow?', '7', '5', '6', '9']
    ]
  },
  {
    id: 'world', title: 'Around the World', icon: '🌍', blurb: 'Capitals, rivers and famous places.',
    questions: [
      ['What is the capital of Australia?', 'Canberra', 'Sydney', 'Melbourne', 'Perth'],
      ['Which river flows through Cairo?', 'The Nile', 'The Amazon', 'The Danube', 'The Tigris'],
      ['Which country is shaped like a boot?', 'Italy', 'Greece', 'Portugal', 'Norway'],
      ['What is the capital of Canada?', 'Ottawa', 'Toronto', 'Vancouver', 'Montreal'],
      ['Which is the largest country by area?', 'Russia', 'Canada', 'China', 'United States'],
      ['On which continent is the Sahara Desert?', 'Africa', 'Asia', 'Australia', 'South America'],
      ['Mount Everest is part of which mountain range?', 'The Himalayas', 'The Andes', 'The Alps', 'The Rockies'],
      ['What is the smallest country in the world by area?', 'Vatican City', 'Monaco', 'San Marino', 'Liechtenstein'],
      ['Which city is famous for its canals and gondolas?', 'Venice', 'Vienna', 'Madrid', 'Prague'],
      ['Most of Iceland is covered in ice.', 'False', 'True'],
      ['What is the capital of Japan?', 'Tokyo', 'Kyoto', 'Osaka', 'Seoul'],
      ['Istanbul lies on which two continents?', 'Europe and Asia', 'Europe and Africa', 'Asia and Africa', 'Asia and Australia']
    ]
  },
  {
    id: 'science', title: 'Science Lab', icon: '🔬', blurb: 'Atoms, planets and the human body.',
    questions: [
      ['Which gas do plants take in from the air to grow?', 'Carbon dioxide', 'Oxygen', 'Helium', 'Hydrogen'],
      ['What is the chemical symbol for gold?', 'Au', 'Ag', 'Gd', 'Go'],
      ['Which planet is known as the Red Planet?', 'Mars', 'Venus', 'Jupiter', 'Mercury'],
      ['How many bones does an adult human usually have?', '206', '186', '226', '306'],
      ['At sea level, water boils at what temperature?', '100 °C', '90 °C', '120 °C', '80 °C'],
      ['What is the largest planet in our solar system?', 'Jupiter', 'Saturn', 'Neptune', 'Earth'],
      ['H2O is better known as what?', 'Water', 'Salt', 'Sugar', 'Oxygen'],
      ['Which organ pumps blood around the body?', 'The heart', 'The liver', 'The lungs', 'The kidneys'],
      ['Sound travels faster than light.', 'False', 'True'],
      ['Which force pulls objects towards the Earth?', 'Gravity', 'Friction', 'Magnetism', 'Tension'],
      ['Which is the hardest of these materials?', 'Diamond', 'Gold', 'Iron', 'Granite'],
      ['What sits at the centre of an atom?', 'The nucleus', 'An electron', 'A molecule', 'A photon']
    ]
  },
  {
    id: 'animals', title: 'Wild Kingdom', icon: '🦊', blurb: 'Creatures big, small and strange.',
    questions: [
      ['Which is the largest animal alive today?', 'Blue whale', 'African elephant', 'Giraffe', 'Whale shark'],
      ['What is a baby kangaroo called?', 'Joey', 'Cub', 'Calf', 'Kit'],
      ['How many legs does a spider have?', '8', '6', '10', '12'],
      ['Which of these birds cannot fly?', 'Penguin', 'Eagle', 'Swallow', 'Pigeon'],
      ['What is the fastest animal on land?', 'Cheetah', 'Lion', 'Horse', 'Greyhound'],
      ['A group of lions is called a what?', 'Pride', 'Pack', 'Herd', 'Flock'],
      ['Bats are completely blind.', 'False', 'True'],
      ['How many hearts does an octopus have?', '3', '1', '2', '5'],
      ['Which of these mammals lays eggs?', 'Platypus', 'Koala', 'Dolphin', 'Hedgehog'],
      ['What do giant pandas mostly eat?', 'Bamboo', 'Fish', 'Honey', 'Insects'],
      ['Which animal can turn its head about 270 degrees?', 'Owl', 'Rabbit', 'Cat', 'Frog'],
      ['What does a tadpole grow up to be?', 'A frog', 'A fish', 'A newt egg', 'A snail']
    ]
  },
  {
    id: 'history', title: 'Time Machine', icon: '⏳', blurb: 'Big moments from the past.',
    questions: [
      ['Who built the pyramids of Giza?', 'The Egyptians', 'The Romans', 'The Greeks', 'The Maya'],
      ['In which year did people first walk on the Moon?', '1969', '1959', '1972', '1981'],
      ['Who painted the Mona Lisa?', 'Leonardo da Vinci', 'Michelangelo', 'Raphael', 'Vincent van Gogh'],
      ['In which year did the Second World War end?', '1945', '1939', '1944', '1950'],
      ['In which city is the Colosseum?', 'Rome', 'Athens', 'Istanbul', 'Paris'],
      ['Who brought the movable-type printing press to Europe?', 'Johannes Gutenberg', 'Isaac Newton', 'Thomas Edison', 'Galileo Galilei'],
      ['Which city hosted the first modern Olympic Games in 1896?', 'Athens', 'Paris', 'London', 'Rome'],
      ['Which wall divided a city from 1961 to 1989?', 'The Berlin Wall', 'Hadrian’s Wall', 'The Great Wall', 'The Western Wall'],
      ['The Vikings came mainly from which region?', 'Scandinavia', 'The Balkans', 'The Alps', 'Iberia'],
      ['Cleopatra lived closer in time to the Moon landing than to the building of the Great Pyramid.', 'True', 'False'],
      ['Who wrote Romeo and Juliet?', 'William Shakespeare', 'Charles Dickens', 'Jane Austen', 'Homer'],
      ['Which ship sank on its first voyage in 1912?', 'Titanic', 'Mayflower', 'Santa Maria', 'Endeavour']
    ]
  },
  {
    id: 'myths', title: 'Gods & Heroes', icon: '🏛️', blurb: 'Tales from Greek mythology.',
    questions: [
      ['Who is the king of the Greek gods?', 'Zeus', 'Apollo', 'Hades', 'Ares'],
      ['Which god rules the sea?', 'Poseidon', 'Ares', 'Hermes', 'Apollo'],
      ['Who is the goddess of wisdom?', 'Athena', 'Aphrodite', 'Hera', 'Artemis'],
      ['Who flew too close to the Sun on wings of wax?', 'Icarus', 'Daedalus', 'Perseus', 'Theseus'],
      ['Which monster had snakes for hair?', 'Medusa', 'The Minotaur', 'The Sphinx', 'The Chimera'],
      ['Which hero could only be wounded in the heel?', 'Achilles', 'Hector', 'Odysseus', 'Heracles'],
      ['Which creature lived in the Labyrinth?', 'The Minotaur', 'A Cyclops', 'The Hydra', 'Cerberus'],
      ['How many heads does Cerberus usually have?', '3', '2', '5', '9'],
      ['Who is the messenger of the gods?', 'Hermes', 'Dionysus', 'Hephaestus', 'Apollo'],
      ['Which city fell to the trick of the wooden horse?', 'Troy', 'Sparta', 'Thebes', 'Corinth'],
      ['On which mountain did the Greek gods live?', 'Olympus', 'Etna', 'Parnassus', 'Athos'],
      ['Who brought fire to humankind?', 'Prometheus', 'Atlas', 'Orpheus', 'Midas']
    ]
  },
  {
    id: 'food', title: 'Kitchen Table', icon: '🍳', blurb: 'What is on the plate?',
    questions: [
      ['What is the main ingredient of guacamole?', 'Avocado', 'Peas', 'Cucumber', 'Kiwi'],
      ['Which country is sushi most closely linked with?', 'Japan', 'China', 'Thailand', 'Vietnam'],
      ['What is tofu made from?', 'Soybeans', 'Rice', 'Milk', 'Potatoes'],
      ['Which cheese goes on a traditional Greek salad?', 'Feta', 'Cheddar', 'Brie', 'Gouda'],
      ['What makes bread dough rise?', 'Yeast', 'Salt', 'Oil', 'Vinegar'],
      ['Which spice comes from a crocus flower?', 'Saffron', 'Cinnamon', 'Paprika', 'Nutmeg'],
      ['Chocolate is made from the seeds of which tree?', 'Cacao', 'Coffee', 'Vanilla', 'Carob'],
      ['Sealed honey can last for years without spoiling.', 'True', 'False'],
      ['Which fruit is dried to make a raisin?', 'Grape', 'Plum', 'Date', 'Fig'],
      ['Hummus is made mainly from what?', 'Chickpeas', 'Lentils', 'Aubergine', 'White beans'],
      ['Which herb is the base of a classic pesto?', 'Basil', 'Parsley', 'Mint', 'Dill'],
      ['Which drink is made by steeping dried leaves in hot water?', 'Tea', 'Lemonade', 'Cocoa', 'Cider']
    ]
  },
  {
    id: 'sports', title: 'Game Day', icon: '🏅', blurb: 'Balls, pitches and podiums.',
    questions: [
      ['How many players does a football (soccer) team have on the pitch?', '11', '9', '10', '12'],
      ['In which sport would you see a slam dunk?', 'Basketball', 'Volleyball', 'Tennis', 'Handball'],
      ['How often are the Summer Olympics normally held?', 'Every 4 years', 'Every 2 years', 'Every 3 years', 'Every 5 years'],
      ['How many rings are on the Olympic flag?', '5', '4', '6', '7'],
      ['In tennis, what is a score of zero called?', 'Love', 'Nil', 'Duck', 'Blank'],
      ['What is the highest score with three darts?', '180', '150', '200', '120'],
      ['Which sport uses a shuttlecock?', 'Badminton', 'Squash', 'Table tennis', 'Cricket'],
      ['Roughly how long is a marathon?', '42 km', '21 km', '30 km', '50 km'],
      ['In which sport does a strike knock down all ten pins?', 'Bowling', 'Golf', 'Baseball', 'Curling'],
      ['How many squares are on a chessboard?', '64', '48', '81', '100'],
      ['In golf, what is one stroke under par called?', 'Birdie', 'Eagle', 'Bogey', 'Albatross'],
      ['A football (soccer) match has two halves of 45 minutes.', 'True', 'False']
    ]
  },
  {
    id: 'logic', title: 'Think Fast', icon: '🧩', blurb: 'Quick sums and sneaky puzzles.',
    questions: [
      ['What is 7 × 8?', '56', '54', '64', '48'],
      ['What comes next: 2, 4, 8, 16, …?', '32', '20', '24', '30'],
      ['How many minutes are in two and a half hours?', '150', '120', '180', '250'],
      ['What is 15% of 200?', '30', '15', '35', '20'],
      ['A farmer has 17 sheep and all but 9 run away. How many are left?', '9', '8', '17', '0'],
      ['What is the next prime number after 7?', '11', '9', '13', '10'],
      ['There are 3 apples and you take 2. How many apples do you have?', '2', '1', '3', '0'],
      ['How many degrees are in a right angle?', '90', '45', '180', '100'],
      ['What is the square root of 144?', '12', '14', '11', '16'],
      ['Which is heavier: a kilo of feathers or a kilo of bricks?', 'They weigh the same', 'The feathers', 'The bricks', 'It depends on the wind'],
      ['What is half of a quarter?', 'One eighth', 'One half', 'One sixth', 'One third'],
      ['At 3:15, what is the angle between the hands of a clock?', '7.5°', '0°', '15°', '30°']
    ]
  }
];

// Added to the packs above, by id.
const MORE = {
  warmup: {
    questions: [
      ['What do you call a baby dog?', 'Puppy', 'Kitten', 'Cub', 'Foal'],
      ['Which shape has exactly three sides?', 'Triangle', 'Square', 'Pentagon', 'Circle'],
      ['Which season comes straight after winter?', 'Spring', 'Summer', 'Autumn', 'Monsoon'],
      ['What do caterpillars turn into?', 'Butterflies', 'Beetles', 'Spiders', 'Snails'],
      ['How many wheels does a tricycle have?', '3', '2', '4', '1'],
      ['What is the opposite of “ancient”?', 'Modern', 'Old', 'Antique', 'Historic'],
      ['Which of these letters is a vowel?', 'E', 'T', 'R', 'S'],
      ['What do you use to write on a blackboard?', 'Chalk', 'Ink', 'Paint', 'Wax']
    ],
    numbers: [
      ['How many keys does a standard piano have?', 88, 40],
      ['How many cards are in a standard deck, without jokers?', 52, 16],
      ['How many dots are there on a normal six-sided die?', 21, 10],
      ['How many hours are there in a week?', 168, 60]
    ],
    orders: [
      ['Shortest stretch of time first.', 'Week', 'Fortnight', 'Month', 'Season']
    ]
  },
  world: {
    questions: [
      ['What is the capital of Spain?', 'Madrid', 'Barcelona', 'Seville', 'Valencia'],
      ['What is the capital of Egypt?', 'Cairo', 'Alexandria', 'Luxor', 'Giza'],
      ['The maple leaf is a symbol of which country?', 'Canada', 'Austria', 'Sweden', 'Japan'],
      ['In which city is the Statue of Liberty?', 'New York', 'Washington', 'Boston', 'Chicago'],
      ['Which is the longest river in South America?', 'The Amazon', 'The Orinoco', 'The Paraná', 'The Magdalena'],
      ['Which of these countries is an island?', 'Cyprus', 'Austria', 'Nepal', 'Bolivia'],
      ['What is the capital of Portugal?', 'Lisbon', 'Porto', 'Madrid', 'Faro'],
      ['Wild penguins live near the North Pole.', 'False', 'True']
    ],
    numbers: [
      ['How tall is Mount Everest, in metres?', 8849, 2500],
      ['About how tall is the Eiffel Tower, in metres?', 330, 150],
      ['How many stars are on the flag of the United States?', 50, 15],
      ['In which year did the Eiffel Tower open?', 1889, 30]
    ],
    orders: [
      ['Smallest country first.', 'Cyprus', 'Greece', 'India', 'Russia'],
      ['From north to south.', 'Oslo', 'Paris', 'Cairo', 'Nairobi']
    ]
  },
  science: {
    questions: [
      ['What is the chemical symbol for iron?', 'Fe', 'Ir', 'In', 'I'],
      ['How do most fish take in oxygen?', 'Through gills', 'Through lungs', 'Through their fins', 'Through their scales'],
      ['Which planet has the most obvious rings?', 'Saturn', 'Mars', 'Venus', 'Mercury'],
      ['What is the science of stars and planets called?', 'Astronomy', 'Astrology', 'Geology', 'Biology'],
      ['Which part of a plant takes water from the soil?', 'The roots', 'The leaves', 'The petals', 'The seeds'],
      ['Which metal is liquid at room temperature?', 'Mercury', 'Tin', 'Lead', 'Zinc'],
      ['Which is the closest star to Earth?', 'The Sun', 'Sirius', 'Polaris', 'Proxima Centauri'],
      ['Humans and bananas share some of the same genes.', 'True', 'False']
    ],
    numbers: [
      ['How many teeth are in a full adult set, wisdom teeth included?', 32, 12],
      ['About how many minutes does sunlight take to reach Earth?', 8, 8],
      ['What is normal human body temperature, in °C?', 37, 8]
    ],
    orders: [
      ['Closest to the Sun first.', 'Mercury', 'Earth', 'Jupiter', 'Neptune'],
      ['Smallest first.', 'Atom', 'Cell', 'Ant', 'Whale']
    ]
  },
  animals: {
    questions: [
      ['What is a baby swan called?', 'Cygnet', 'Gosling', 'Duckling', 'Chick'],
      ['Which animal is famous for changing colour?', 'Chameleon', 'Gecko', 'Toad', 'Newt'],
      ['What is a group of wolves called?', 'Pack', 'Herd', 'Flock', 'School'],
      ['Which is the tallest animal on Earth?', 'Giraffe', 'Elephant', 'Ostrich', 'Camel'],
      ['Which insect makes its own light?', 'Firefly', 'Moth', 'Cricket', 'Ladybird'],
      ['A shark is a type of what?', 'Fish', 'Mammal', 'Reptile', 'Amphibian'],
      ['Where does a koala spend most of its time?', 'In trees', 'In burrows', 'In rivers', 'In caves'],
      ['An ostrich’s eye is bigger than its brain.', 'True', 'False']
    ],
    numbers: [
      ['About how many months does an African elephant pregnancy last?', 22, 12],
      ['How many eyes do most spiders have?', 8, 6]
    ],
    orders: [
      ['Slowest first.', 'Tortoise', 'Human', 'Horse', 'Cheetah'],
      ['The life of a butterfly, from the start.', 'Egg', 'Caterpillar', 'Chrysalis', 'Butterfly']
    ]
  },
  history: {
    questions: [
      ['Which ancient people started the Olympic Games?', 'The Greeks', 'The Romans', 'The Egyptians', 'The Persians'],
      ['What picture writing did ancient Egyptians use?', 'Hieroglyphs', 'Runes', 'Cuneiform', 'Morse code'],
      ['Who was the first person to walk on the Moon?', 'Neil Armstrong', 'Buzz Aldrin', 'Yuri Gagarin', 'John Glenn'],
      ['Who was the first person in space?', 'Yuri Gagarin', 'Neil Armstrong', 'Alan Shepard', 'Valentina Tereshkova'],
      ['Which empire built Machu Picchu?', 'The Inca', 'The Aztec', 'The Maya', 'The Olmec'],
      ['Julius Caesar was a leader of which people?', 'The Romans', 'The Greeks', 'The Gauls', 'The Huns'],
      ['Who painted the ceiling of the Sistine Chapel?', 'Michelangelo', 'Raphael', 'Donatello', 'Botticelli'],
      ['Which country built the Great Wall?', 'China', 'India', 'Japan', 'Mongolia']
    ],
    numbers: [
      ['In which year did Columbus first reach the Americas?', 1492, 40],
      ['In which year did the Wright brothers first fly a powered plane?', 1903, 25],
      ['In which year did the first iPhone go on sale?', 2007, 8],
      ['In which year did the French Revolution begin?', 1789, 40]
    ],
    orders: [
      ['Earliest age first.', 'Stone Age', 'Bronze Age', 'Iron Age', 'Space Age'],
      ['Which was invented first? Oldest to newest.', 'The wheel', 'The printing press', 'The telephone', 'The internet']
    ]
  },
  myths: {
    questions: [
      ['Who is the Greek god of the underworld?', 'Hades', 'Apollo', 'Ares', 'Dionysus'],
      ['Who is the goddess of love?', 'Aphrodite', 'Hera', 'Artemis', 'Demeter'],
      ['Which bird is reborn from its own ashes?', 'Phoenix', 'Griffin', 'Harpy', 'Roc'],
      ['What did everything King Midas touched turn into?', 'Gold', 'Stone', 'Ice', 'Silver'],
      ['Who opened a jar and let trouble into the world?', 'Pandora', 'Helen', 'Penelope', 'Circe'],
      ['In Norse myth, who swings the hammer Mjölnir?', 'Thor', 'Odin', 'Loki', 'Freya'],
      ['Which creature is half horse and half human?', 'Centaur', 'Satyr', 'Sphinx', 'Siren'],
      ['Aphrodite is said to have risen from the sea at Cyprus.', 'True', 'False']
    ],
    numbers: [
      ['How many labours did Heracles carry out?', 12, 6],
      ['How many Muses were there?', 9, 5],
      ['How many years did Odysseus take to get home from Troy?', 10, 6]
    ],
    orders: [
      ['Oldest generation first.', 'Gaia', 'Cronus', 'Zeus', 'Athena'],
      ['Tell the story of Icarus in order.', 'Trapped on Crete', 'Wings are made', 'Flies too high', 'Falls into the sea']
    ]
  },
  food: {
    questions: [
      ['Which country does pizza Margherita come from?', 'Italy', 'France', 'Spain', 'Greece'],
      ['What is the main ingredient of an omelette?', 'Eggs', 'Flour', 'Potatoes', 'Cheese'],
      ['Which vegetable are French fries made from?', 'Potato', 'Carrot', 'Turnip', 'Parsnip'],
      ['Which fruit wears its seeds on the outside?', 'Strawberry', 'Raspberry', 'Cherry', 'Kiwi'],
      ['What is the creamy base of tzatziki?', 'Yoghurt', 'Mayonnaise', 'Cream cheese', 'Butter'],
      ['Which nut is marzipan made from?', 'Almond', 'Walnut', 'Cashew', 'Hazelnut'],
      ['Paella is a famous dish from which country?', 'Spain', 'Mexico', 'Portugal', 'Italy'],
      ['Some of the earliest farmed carrots were purple.', 'True', 'False']
    ],
    numbers: [
      ['About what percentage of a cucumber is water?', 95, 25],
      ['How many millilitres are in a litre?', 1000, 500]
    ],
    orders: [
      ['Mildest first.', 'Bell pepper', 'Jalapeño', 'Cayenne', 'Habanero'],
      ['Making bread: put the steps in order.', 'Mix', 'Knead', 'Let it rise', 'Bake']
    ]
  },
  sports: {
    questions: [
      ['Which sport is played at Wimbledon?', 'Tennis', 'Cricket', 'Golf', 'Polo'],
      ['How many points is a basketball free throw worth?', '1', '2', '3', '4'],
      ['In which sport would you swim the butterfly?', 'Swimming', 'Rowing', 'Gymnastics', 'Surfing'],
      ['Which colour card sends a footballer off?', 'Red', 'Yellow', 'Blue', 'Black'],
      ['The Tour de France is a race in which sport?', 'Cycling', 'Running', 'Motor racing', 'Sailing'],
      ['In which sport do players hit a puck?', 'Ice hockey', 'Cricket', 'Lacrosse', 'Baseball'],
      ['In which sport do you score a touchdown?', 'American football', 'Netball', 'Volleyball', 'Cricket'],
      ['Table tennis is also known as ping-pong.', 'True', 'False']
    ],
    numbers: [
      ['How long is an Olympic swimming pool, in metres?', 50, 30],
      ['How many holes are on a full golf course?', 18, 8]
    ],
    orders: [
      ['Smallest ball first.', 'Golf ball', 'Tennis ball', 'Football', 'Basketball'],
      ['Fewest players on a team first.', 'Tennis doubles', 'Basketball', 'Football', 'Rugby union']
    ]
  },
  logic: {
    questions: [
      ['What is 9 × 6?', '54', '56', '45', '63'],
      ['What comes next: 1, 1, 2, 3, 5, …?', '8', '7', '9', '10'],
      ['If yesterday was Friday, what day is tomorrow?', 'Sunday', 'Saturday', 'Monday', 'Thursday'],
      ['What is 1,000 minus 1?', '999', '990', '909', '9,999'],
      ['Which is the odd one out: 3, 5, 9, 11?', '9', '3', '5', '11'],
      ['Tom’s mum has three children: Snap, Crackle and…?', 'Tom', 'Pop', 'Bang', 'Fizz'],
      ['How many months have at least 28 days?', '12', '1', '6', '11'],
      ['A bat and ball cost 1.10. The bat costs 1.00 more than the ball. What does the ball cost?', '0.05', '0.10', '0.15', '1.00']
    ],
    numbers: [
      ['How many seconds are there in an hour?', 3600, 1200],
      ['Fold a sheet of paper in half three times. How many layers?', 8, 6]
    ],
    orders: [
      ['Smallest number first.', '¼', '⅓', '0.5', '¾']
    ]
  }
};

PACKS.push({
  id: 'emoji', title: 'Emoji Riddles', icon: '🤔', blurb: 'Read the pictures, say the word.',
  questions: [
    ['What do these make? 🌧️ + 🏹', 'Rainbow', 'Umbrella', 'Hailstorm', 'Sunset'],
    ['What do these make? ☀️ + 🌼', 'Sunflower', 'Daisy chain', 'Summer', 'Starfish'],
    ['What do these make? ⭐ + 🐟', 'Starfish', 'Swordfish', 'Jellyfish', 'Stingray'],
    ['What do these make? 🍯 + 🌙', 'Honeymoon', 'Moonlight', 'Beehive', 'Pancake'],
    ['What do these make? 🧈 + 🪰', 'Butterfly', 'Dragonfly', 'Margarine', 'Fruit fly'],
    ['What do these make? 🐴 + 👟', 'Horseshoe', 'Saddle', 'Stirrup', 'Racehorse'],
    ['What do these make? 🍳 + 🎂', 'Pancake', 'Omelette', 'Cupcake', 'Waffle'],
    ['What do these make? 💧 + 🍈', 'Watermelon', 'Coconut', 'Raindrop', 'Lemonade'],
    ['What do these make? 📚 + 🐛', 'Bookworm', 'Library', 'Caterpillar', 'Homework'],
    ['What do these make? 👑 + 🐝', 'Queen bee', 'Honey', 'Princess', 'Wasp'],
    ['What do these make? 🌕 + 🚶', 'Moonwalk', 'Spacewalk', 'Werewolf', 'Night hike'],
    ['What do these make? 🦷 + 🧚', 'Tooth fairy', 'Dentist', 'Toothbrush', 'Mermaid'],
    ['What do these make? 🌶️ + 🐶', 'Hot dog', 'Chilli', 'Sausage', 'Puppy'],
    ['What do these make? 🧠 + ⛈️', 'Brainstorm', 'Headache', 'Nightmare', 'Daydream'],
    ['What do these make? 🔑 + 🛹', 'Keyboard', 'Skateboard', 'Padlock', 'Keyring'],
    ['What do these make? 🔥 + 🪰', 'Firefly', 'Dragonfly', 'Campfire', 'Butterfly']
  ]
});

for (const pack of PACKS) {
  const more = MORE[pack.id] || {};
  pack.questions = pack.questions.concat(more.questions || []);
  pack.numbers = more.numbers || [];
  pack.orders = more.orders || [];
}

module.exports = { PACKS };
