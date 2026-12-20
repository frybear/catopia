// Cat trivia. Keep to well-established facts: popular "cat facts" that are
// shaky or disputed don't belong here.

export interface Question {
  question: string;
  answer: string;
  /** Three wrong but believable answers. */
  wrong: [string, string, string];
  /** Shown after answering. */
  fact: string;
}

export const QUESTIONS: Question[] = [
  {
    question: 'How many toes does a typical cat have in total?',
    answer: '18',
    wrong: ['16', '20', '24'],
    fact: 'Five on each front paw and four on each back paw.',
  },
  {
    question: 'What are cats with extra toes called?',
    answer: 'Polydactyl',
    wrong: ['Ambidextrous', 'Multipaw', 'Digitigrade'],
    fact: 'Polydactyl cats were common on ships, and many of the cats at Ernest Hemingway’s home in Florida have extra toes.',
  },
  {
    question: 'What is a group of kittens called?',
    answer: 'A kindle',
    wrong: ['A clowder', 'A pounce', 'A gaggle'],
    fact: 'A group of adult cats is a clowder; a group of kittens is a kindle (or simply a litter).',
  },
  {
    question: 'What is a group of adult cats called?',
    answer: 'A clowder',
    wrong: ['A pride', 'A kindle', 'A murder'],
    fact: '“Clowder” is an old word related to “clutter”. A murder is a group of crows.',
  },
  {
    question: 'What is a female cat called?',
    answer: 'A queen',
    wrong: ['A doe', 'A jill', 'A dam'],
    fact: 'An unneutered male is a tom, and a female, especially a mother cat, is a queen.',
  },
  {
    question: 'Roughly how many hours a day does an adult cat sleep?',
    answer: '12 to 16',
    wrong: ['4 to 6', '8', '20 to 22'],
    fact: 'Cats are most active at dawn and dusk and doze through much of the rest of the day.',
  },
  {
    question: 'Which taste can cats not detect?',
    answer: 'Sweet',
    wrong: ['Salty', 'Sour', 'Bitter'],
    fact: 'Cats carry a broken copy of one of the genes needed for sweet taste receptors.',
  },
  {
    question: 'Almost all calico and tortoiseshell cats are…',
    answer: 'Female',
    wrong: ['Male', 'Kittens', 'Long-haired'],
    fact: 'The orange and black coat genes sit on the X chromosome, so a mix usually needs two X chromosomes.',
  },
  {
    question: 'Most orange (ginger) cats are…',
    answer: 'Male',
    wrong: ['Female', 'Deaf', 'Siamese'],
    fact: 'A male needs only one copy of the orange gene on his single X chromosome; a female needs two. About 4 in 5 orange cats are male.',
  },
  {
    question: 'When a cat sniffs something with its mouth slightly open, what is it using?',
    answer: 'Its vomeronasal (Jacobson’s) organ',
    wrong: ['Its whiskers', 'Its tonsils', 'Its third eyelid'],
    fact: 'This open-mouthed sniff is called the Flehmen response. It helps cats read scent messages from other cats.',
  },
  {
    question: 'Which breed is famous for having little or no tail?',
    answer: 'Manx',
    wrong: ['Ragdoll', 'Burmese', 'Abyssinian'],
    fact: 'The Manx comes from the Isle of Man, between Great Britain and Ireland.',
  },
  {
    question: 'Which breed is a big, fluffy “gentle giant” and one of the largest domestic cats?',
    answer: 'Maine Coon',
    wrong: ['Singapura', 'Devon Rex', 'Cornish Rex'],
    fact: 'Maine Coons have tufted ears, a thick water-resistant coat and a long bushy tail for snowy winters.',
  },
  {
    question: 'Which breed is known for ears that fold forward and down?',
    answer: 'Scottish Fold',
    wrong: ['Siamese', 'Russian Blue', 'Bengal'],
    fact: 'The fold comes from a gene that affects cartilage, which can also cause joint problems.',
  },
  {
    question: 'Which breed is known for being (almost) hairless?',
    answer: 'Sphynx',
    wrong: ['Persian', 'Norwegian Forest Cat', 'Birman'],
    fact: 'Sphynx cats aren’t fully bald: most have a fine peach-fuzz coat, and need regular baths to remove skin oils.',
  },
  {
    question: 'Which breed is known for its curly coat?',
    answer: 'Devon Rex',
    wrong: ['Manx', 'Siamese', 'Maine Coon'],
    fact: 'Rex breeds such as the Devon and Cornish Rex have short, wavy coats.',
  },
  {
    question: 'Which breed is nicknamed “the swimming cat”?',
    answer: 'Turkish Van',
    wrong: ['Persian', 'Ragdoll', 'Sphynx'],
    fact: 'Many Turkish Vans enjoy water, and their coat is soft and somewhat water-resistant.',
  },
  {
    question: 'Why are a Siamese cat’s face, ears, paws and tail darker than its body?',
    answer: 'Those parts are cooler',
    wrong: ['They get more sun', 'They are older fur', 'It’s dirt from the ground'],
    fact: 'The Siamese pigment enzyme only works below body temperature, so color shows on the coolest parts.',
  },
  {
    question: 'Which ancient civilization worshipped a cat-headed goddess?',
    answer: 'Ancient Egypt',
    wrong: ['Ancient Rome', 'The Vikings', 'The Aztecs'],
    fact: 'The goddess Bastet was often shown as a cat or a woman with a cat’s head.',
  },
  {
    question: 'What was the name of the Egyptian cat goddess?',
    answer: 'Bastet',
    wrong: ['Isis', 'Anubis', 'Hathor'],
    fact: 'Her temple city, Bubastis, held huge festivals, and many mummified cats were found there.',
  },
  {
    question: 'The oldest known burial of a cat with a person was found on which island?',
    answer: 'Cyprus',
    wrong: ['Crete', 'Sicily', 'Malta'],
    fact: 'The grave is about 9,500 years old. Cats aren’t native to Cyprus, so people must have brought them.',
  },
  {
    question: 'Which wild cat is the ancestor of the domestic cat?',
    answer: 'The African wildcat',
    wrong: ['The lynx', 'The ocelot', 'The snow leopard'],
    fact: 'Pet cats descend from the African (Near Eastern) wildcat, Felis lybica.',
  },
  {
    question: 'What is the scientific name of the domestic cat?',
    answer: 'Felis catus',
    wrong: ['Panthera domestica', 'Canis felis', 'Lynx minor'],
    fact: 'Felis is the genus of small wild cats; Panthera holds lions, tigers, leopards and jaguars.',
  },
  {
    question: 'What color are almost all kittens’ eyes when they first open?',
    answer: 'Blue',
    wrong: ['Green', 'Yellow', 'Brown'],
    fact: 'Kittens’ eyes open at 1–2 weeks old, and their adult color usually appears over the next couple of months.',
  },
  {
    question: 'What are a cat’s whiskers called?',
    answer: 'Vibrissae',
    wrong: ['Papillae', 'Cilia', 'Tendrils'],
    fact: 'Whiskers are deeply rooted and very sensitive, helping cats feel their way in the dark.',
  },
  {
    question: 'Which bone lets cats squeeze through small gaps because it floats loose instead of joining the skeleton?',
    answer: 'The collarbone',
    wrong: ['The kneecap', 'The jawbone', 'The tailbone'],
    fact: 'A cat’s small, free-floating collarbones let its shoulders move closer together.',
  },
  {
    question: 'What is the reflex that helps a falling cat land on its feet called?',
    answer: 'The righting reflex',
    wrong: ['The startle reflex', 'The landing reflex', 'The blink reflex'],
    fact: 'Kittens start to develop it at about 3–4 weeks old. Falls can still badly hurt cats, so screens on windows help.',
  },
  {
    question: 'Which of these plants is extremely dangerous to cats?',
    answer: 'Lilies',
    wrong: ['Spider plant', 'Cat grass', 'Catnip'],
    fact: 'Even a little pollen or water from a vase of lilies can cause kidney failure in cats.',
  },
  {
    question: 'What is the chemical in catnip that excites cats?',
    answer: 'Nepetalactone',
    wrong: ['Caffeine', 'Melatonin', 'Menthol'],
    fact: 'Catnip is a plant in the mint family. Silver vine works on many cats that ignore catnip.',
  },
  {
    question: 'About how many cats react to catnip?',
    answer: 'About 2 in 3',
    wrong: ['Every cat', 'About 1 in 20', 'Only kittens'],
    fact: 'The reaction is inherited, and kittens usually don’t respond until they’re a few months old.',
  },
  {
    question: 'What does a slow blink from a cat usually mean?',
    answer: 'It feels relaxed and friendly',
    wrong: ['It is sleepy and wants you to leave', 'It is about to pounce', 'It has something in its eye'],
    fact: 'A study found cats are more likely to approach people who slow-blink back at them.',
  },
  {
    question: 'A cat holding its tail straight up usually means…',
    answer: '“Hello, friend!”',
    wrong: ['“I’m scared”', '“I’m angry”', '“I’m hunting”'],
    fact: 'A raised tail, often with a little hook at the tip, is a friendly greeting.',
  },
  {
    question: 'Why do cats usually climb down trees backwards?',
    answer: 'Their claws curve the wrong way for going down headfirst',
    wrong: ['They are afraid of heights', 'Their eyes only see upward', 'Their tails get in the way'],
    fact: 'The curved claws grip well going up, but going down headfirst they can’t hold the cat’s weight.',
  },
  {
    question: 'Where do cats sweat from?',
    answer: 'Their paw pads',
    wrong: ['Their ears', 'Their noses', 'All over their skin'],
    fact: 'That’s why nervous cats can leave damp paw prints, for example at the vet.',
  },
  {
    question: 'What makes cats’ eyes glow in the dark?',
    answer: 'A mirror-like layer called the tapetum lucidum',
    wrong: ['Glowing chemicals in their tears', 'Tiny lights in the iris', 'Static electricity'],
    fact: 'The layer bounces light back through the eye, helping cats see in dim light.',
  },
  {
    question: 'Why do cats knead with their paws?',
    answer: 'It started when they nursed as kittens',
    wrong: ['To sharpen their claws', 'To check for bugs', 'To warm their paws up'],
    fact: 'Kittens knead their mother to get milk flowing, and many adult cats keep kneading when they feel content.',
  },
  {
    question: 'Cats must get meat in their diet. What is this kind of animal called?',
    answer: 'An obligate carnivore',
    wrong: ['An omnivore', 'An herbivore', 'A frugivore'],
    fact: 'Cats can’t make some nutrients themselves and need to get them from meat.',
  },
  {
    question: 'Which nutrient must cats get from food, which is why dog food isn’t enough for them?',
    answer: 'Taurine',
    wrong: ['Vitamin C', 'Fiber', 'Caffeine'],
    fact: 'Without taurine, cats can develop heart disease and blindness, so it’s added to cat food.',
  },
  {
    question: 'Is a saucer of cow’s milk good for an adult cat?',
    answer: 'No, many adult cats can’t digest it well',
    wrong: ['Yes, every day', 'Only if it’s warm', 'Yes, instead of water'],
    fact: 'Most cats lose much of their ability to digest lactose after weaning, so milk can upset their stomachs.',
  },
  {
    question: 'How many teeth does an adult cat have?',
    answer: '30',
    wrong: ['20', '26', '42'],
    fact: 'Kittens have 26 baby teeth, which are replaced by 30 adult teeth by about 6 months old.',
  },
  {
    question: 'What makes a cat’s tongue feel rough?',
    answer: 'Tiny backward-facing hooks',
    wrong: ['Grains of sand', 'Taste buds', 'Dry skin'],
    fact: 'The hooks, called papillae, work like a comb when cats groom and help them lick meat off bones.',
  },
  {
    question: 'Who do adult cats mostly meow at?',
    answer: 'People',
    wrong: ['Other cats', 'Birds', 'Their reflection'],
    fact: 'Adult cats rarely meow to each other. Meowing is mostly how they talk to us.',
  },
  {
    question: 'White cats with blue eyes are more likely than other cats to be…',
    answer: 'Deaf',
    wrong: ['Left-pawed', 'Long-lived', 'Afraid of water'],
    fact: 'The gene for an all-white coat and blue eyes is linked to deafness, sometimes in just one ear.',
  },
  {
    question: 'How long is a cat pregnant for?',
    answer: 'About 2 months',
    wrong: ['About 3 weeks', 'About 5 months', 'About 9 months'],
    fact: 'Pregnancy usually lasts around 63–67 days, and a typical litter is about 4 kittens.',
  },
  {
    question: 'What is the name of the Japanese lucky cat figurine with a raised paw?',
    answer: 'Maneki-neko',
    wrong: ['Hello Kitty', 'Totoro', 'Daruma'],
    fact: 'A raised left paw is said to welcome customers, and a raised right paw to bring money.',
  },
  {
    question: 'What is a fear of cats called?',
    answer: 'Ailurophobia',
    wrong: ['Arachnophobia', 'Cynophobia', 'Felinosis'],
    fact: 'It comes from the Greek “ailouros”, meaning cat. A cat lover is an ailurophile.',
  },
  {
    question: 'How old was Creme Puff, the oldest cat on record, when she died?',
    answer: '38',
    wrong: ['24', '29', '45'],
    fact: 'Creme Puff lived in Texas from 1967 to 2005. Indoor cats commonly live about 12–18 years.',
  },
  {
    question: 'What is the third eyelid in a cat’s eye called?',
    answer: 'The nictitating membrane',
    wrong: ['The cornea', 'The pupil', 'The retina'],
    fact: 'It sweeps across the eye to protect and moisten it. Seeing it a lot can be a sign the cat is unwell.',
  },
];
