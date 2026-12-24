// The built-in quizzes. Each question is [text, correct, wrong, wrong, wrong];
// answers are shuffled when a game starts. Keep facts that will not go out of
// date (no current records or office holders). `npm run check` validates them.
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

module.exports = { PACKS };
