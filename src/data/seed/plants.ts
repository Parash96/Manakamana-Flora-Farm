import type { Category, Subcategory } from "../types.ts";

export interface SeedPlant {
  name: string;
  localName: string;
  scientificName: string;
  category: Exclude<Category, "supplies">;
  subcategory: Subcategory | null;
  shortDescription: string;
  description: string;
  care: { sunlight: string; water: string; season: string; height: string };
  /** Rs, price of the small grow bag; other options are derived by multipliers. */
  basePrice: number;
  /** Wikimedia Commons search text used by scripts/images.mjs. */
  imageQuery: string;
  /** Optional: pin a specific Commons file title (e.g. "File:Foo.jpg") to override the search. */
  imageFile?: string;
  /** Plain-English alt text describing the photo. */
  imageAlt: string;
  featured?: boolean;
  plantOfTheMonth?: boolean;
}

const sun = "Full sun";
const part = "Partial shade";
const bright = "Bright indirect light";

export const PLANTS: SeedPlant[] = [
  // A) Perennials
  {
    name: "Bougainvillea", localName: "बोगनभिलिया", scientificName: "Bougainvillea glabra",
    category: "perennials", subcategory: null,
    shortDescription: "Vigorous climber covered in papery, brightly coloured bracts.",
    description: "Bougainvillea is a woody climber whose showy colour comes from papery bracts around small white flowers. It flowers heavily in warm, sunny spots and can be trained over walls, fences and arches.",
    care: { sunlight: sun, water: "Let the soil dry between waterings", season: "Blooms in warm months", height: "3-6 m climbing" },
    basePrice: 350, imageQuery: "Bougainvillea glabra flowers", imageAlt: "Pink bougainvillea flowers covering a wall", featured: true,
  },
  {
    name: "Hibiscus", localName: "गुड्हल", scientificName: "Hibiscus rosa-sinensis",
    category: "perennials", subcategory: null,
    shortDescription: "Large trumpet flowers on a glossy evergreen shrub.",
    description: "Hibiscus rosa-sinensis is an evergreen shrub with large, trumpet-shaped flowers in red, pink, orange and yellow. Each flower lasts about a day, but the plant keeps producing new buds through the warm season.",
    care: { sunlight: sun, water: "Water regularly, keep evenly moist", season: "Blooms spring to autumn", height: "1-3 m" },
    basePrice: 300, imageQuery: "Hibiscus rosa-sinensis red flower", imageFile: "File:Hibiscus rosa-sinensis 22.jpg", imageAlt: "Pink hibiscus flower with a long central stamen",
  },
  {
    name: "Jasmine", localName: "चमेली", scientificName: "Jasminum officinale",
    category: "perennials", subcategory: null,
    shortDescription: "Fragrant white flowers on a twining climber.",
    description: "Jasmine is a twining climber known for its sweetly scented white flowers. It does well on a trellis or railing and flowers most freely in a sunny, sheltered spot.",
    care: { sunlight: "Full sun to light shade", water: "Water when the top soil feels dry", season: "Blooms in warm months", height: "2-5 m climbing" },
    basePrice: 300, imageQuery: "Jasminum officinale flowers", imageFile: "File:Jasminum officinale 2892.jpg", imageAlt: "White jasmine flowers among green leaves", featured: true,
  },
  {
    name: "Ixora", localName: "इक्जोरा", scientificName: "Ixora coccinea",
    category: "perennials", subcategory: null,
    shortDescription: "Dense clusters of small star-shaped flowers in fiery colours.",
    description: "Ixora is a compact evergreen shrub with rounded clusters of small tubular flowers in red, orange, yellow or pink, set against dark glossy leaves. It prefers slightly acidic soil.",
    care: { sunlight: "Full sun to partial shade", water: "Keep soil lightly moist", season: "Blooms most of the year in warmth", height: "0.6-1.5 m" },
    basePrice: 350, imageQuery: "Ixora coccinea flowers", imageAlt: "Clusters of pink-red ixora flowers",
  },
  {
    name: "Lavender", localName: "ल्याभेन्डर", scientificName: "Lavandula angustifolia",
    category: "perennials", subcategory: null,
    shortDescription: "Silvery, aromatic foliage with purple flower spikes.",
    description: "Lavender is a hardy, aromatic herb with grey-green leaves and spikes of purple flowers loved by bees. It needs sharp drainage and plenty of sun.",
    care: { sunlight: sun, water: "Water sparingly, never waterlogged", season: "Blooms late spring to summer", height: "30-60 cm" },
    basePrice: 450, imageQuery: "Lavandula angustifolia field flowers", imageFile: "File:Lavandula angustifolia (2).jpg", imageAlt: "Rows of lavender growing in a field",
  },
  {
    name: "Daylily", localName: "डेलिलि", scientificName: "Hemerocallis fulva",
    category: "perennials", subcategory: null,
    shortDescription: "Hardy clumping perennial with lily-like flowers.",
    description: "Daylilies form tough, grassy clumps and send up tall stems of lily-shaped flowers. Each bloom lasts a single day, but each stem carries many buds that open in turn.",
    care: { sunlight: "Full sun to partial shade", water: "Moderate, tolerates dry spells", season: "Blooms early to mid summer", height: "60-100 cm" },
    basePrice: 300, imageQuery: "Hemerocallis fulva orange daylily", imageAlt: "Orange daylily flowers on tall stems",
  },
  {
    name: "Rosemary", localName: "रोजमेरी", scientificName: "Salvia rosmarinus",
    category: "perennials", subcategory: null,
    shortDescription: "Evergreen aromatic herb with needle-like leaves.",
    description: "Rosemary is an evergreen shrubby herb with narrow, fragrant leaves used in cooking. It carries small pale blue flowers and prefers a sunny, well-drained position.",
    care: { sunlight: sun, water: "Water when soil is dry", season: "Plant in spring or autumn", height: "0.5-1.5 m" },
    basePrice: 250, imageQuery: "Rosmarinus officinalis rosemary flowering", imageAlt: "Rosemary branches with small blue flowers",
  },
  {
    name: "Rose", localName: "गुलाफ", scientificName: "Rosa hybrida",
    category: "perennials", subcategory: null,
    shortDescription: "Classic scented flowers in many colours.",
    description: "Garden roses are woody shrubs grown for their layered, often scented flowers, available in red, pink, yellow, white and many blends. Regular pruning keeps them flowering well.",
    care: { sunlight: "At least 6 hours of sun", water: "Deep watering at the base", season: "Blooms spring and autumn", height: "0.6-1.5 m" },
    basePrice: 400, imageQuery: "Rosa hybrid tea rose flower garden", imageAlt: "Peach and orange roses in bloom", featured: true,
  },
  {
    name: "Gardenia", localName: "गार्डेनिया", scientificName: "Gardenia jasminoides",
    category: "perennials", subcategory: null,
    shortDescription: "Creamy white, intensely fragrant flowers on glossy leaves.",
    description: "Gardenia jasminoides is an evergreen shrub with dark, glossy leaves and creamy white, strongly scented flowers. It likes acidic, moist, well-drained soil and shelter from harsh midday sun.",
    care: { sunlight: "Bright light, light afternoon shade", water: "Keep soil evenly moist", season: "Blooms late spring to summer", height: "0.6-1.8 m" },
    basePrice: 500, imageQuery: "Gardenia jasminoides flower", imageAlt: "White gardenia flower among glossy green leaves",
  },
  {
    name: "Plumeria", localName: "चम्पा", scientificName: "Plumeria rubra",
    category: "perennials", subcategory: null,
    shortDescription: "Frangipani with sweetly scented, waxy flowers.",
    description: "Plumeria, also called frangipani, is a small tree with thick succulent branches and clusters of waxy, fragrant flowers in white, yellow, pink or red. It drops its leaves in the cool season.",
    care: { sunlight: sun, water: "Water sparingly, let it dry out", season: "Blooms in warm months", height: "2-5 m" },
    basePrice: 600, imageQuery: "Plumeria rubra flowers", imageAlt: "White plumeria flowers with pink edges",
  },

  // B) Seasonal flowers - winter
  {
    name: "Marigold", localName: "सयपत्री", scientificName: "Tagetes erecta",
    category: "seasonal", subcategory: "winter",
    shortDescription: "Bright orange and yellow pom-pom blooms.",
    description: "Marigold is a quick-growing annual with dense, ruffled orange and yellow flowers. It is widely used for garlands and offerings, and is easy to grow in a sunny bed or pot.",
    care: { sunlight: sun, water: "Water when top soil is dry", season: "Cool season, autumn to winter", height: "30-90 cm" },
    basePrice: 70, imageQuery: "Tagetes erecta marigold flower", imageAlt: "Deep red marigold flower", featured: true,
  },
  {
    name: "Petunia", localName: "पेटुनिया", scientificName: "Petunia hybrida",
    category: "seasonal", subcategory: "winter",
    shortDescription: "Trumpet flowers in pink, purple, red and white.",
    description: "Petunias are free-flowering annuals with soft, trumpet-shaped blooms in many colours. They suit hanging baskets, window boxes and beds.",
    care: { sunlight: sun, water: "Water regularly, avoid soggy soil", season: "Cool season", height: "20-40 cm" },
    basePrice: 80, imageQuery: "Petunia hybrida flowers", imageAlt: "Pink petunia flowers",
  },
  {
    name: "Pansy", localName: "प्यान्जी", scientificName: "Viola × wittrockiana",
    category: "seasonal", subcategory: "winter",
    shortDescription: "Cheerful face-like flowers for cool weather.",
    description: "Pansies are low annuals with velvety, face-like flowers in purple, yellow, white, blue and blends. They thrive in cool weather and suit pots and borders.",
    care: { sunlight: "Full sun to partial shade", water: "Keep soil lightly moist", season: "Winter", height: "15-25 cm" },
    basePrice: 70, imageQuery: "Viola wittrockiana pansy flowers", imageFile: "File:Viola x wittrockiana (Pansy).jpg", imageAlt: "Yellow and dark purple pansy flower",
  },
  {
    name: "Calendula", localName: "क्यालेन्डुला", scientificName: "Calendula officinalis",
    category: "seasonal", subcategory: "winter",
    shortDescription: "Sunny orange daisy-like flowers, easy to grow.",
    description: "Calendula, or pot marigold, is a hardy annual with bright orange or yellow daisy-like flowers. The petals are edible and it grows well in cool weather.",
    care: { sunlight: sun, water: "Moderate", season: "Winter", height: "30-60 cm" },
    basePrice: 70, imageQuery: "Calendula officinalis flower", imageFile: "File:Calendula officinalis 12012015.jpg", imageAlt: "Yellow-orange calendula flower in bloom",
  },
  {
    name: "Dianthus", localName: "डायन्थस", scientificName: "Dianthus chinensis",
    category: "seasonal", subcategory: "winter",
    shortDescription: "Fringed, lightly clove-scented flowers on neat clumps.",
    description: "Dianthus forms compact tufts of narrow blue-green leaves topped with fringed flowers in pink, red and white, often with a light clove scent. It suits borders and pots.",
    care: { sunlight: sun, water: "Moderate, good drainage", season: "Winter to early spring", height: "15-40 cm" },
    basePrice: 80, imageQuery: "Dianthus chinensis flowers", imageAlt: "Red and white dianthus flower with fringed petals",
  },
  {
    name: "Snapdragon", localName: "स्न्यापड्रागन", scientificName: "Antirrhinum majus",
    category: "seasonal", subcategory: "winter",
    shortDescription: "Tall spikes of snapping, two-lipped flowers.",
    description: "Snapdragons produce tall spikes of two-lipped flowers that open like little dragon jaws when pinched. They come in nearly every colour and make good cut flowers.",
    care: { sunlight: sun, water: "Moderate, keep leaves dry", season: "Winter to spring", height: "30-90 cm" },
    basePrice: 90, imageQuery: "Antirrhinum majus snapdragon flowers", imageFile: "File:P1000533 Antirrhinum majus (Snapdragon) (Scrophulariaceae) Flower.JPG", imageAlt: "Pink snapdragon flowers",
  },
  {
    name: "Chrysanthemum", localName: "गोदावरी", scientificName: "Chrysanthemum morifolium",
    category: "seasonal", subcategory: "winter",
    shortDescription: "Full, many-petalled blooms in autumn colours.",
    description: "Chrysanthemums are autumn-flowering perennials with full, many-petalled blooms in yellow, white, pink, bronze and purple. They are popular in pots and as cut flowers.",
    care: { sunlight: sun, water: "Keep evenly moist", season: "Autumn to winter", height: "30-90 cm" },
    basePrice: 130, imageQuery: "Chrysanthemum morifolium flowers", imageAlt: "Red chrysanthemum flower covered in dew drops", featured: true,
  },
  {
    name: "Dahlia", localName: "डालिया", scientificName: "Dahlia pinnata",
    category: "seasonal", subcategory: "winter",
    shortDescription: "Large, richly layered blooms from tuberous plants.",
    description: "Dahlias grow from tubers and produce large, intricately layered flowers in nearly every colour except true blue. Regular deadheading encourages more blooms.",
    care: { sunlight: sun, water: "Deep watering, avoid wet leaves", season: "Late summer to early winter", height: "40-150 cm" },
    basePrice: 150, imageQuery: "Dahlia pinnata flower", imageAlt: "Purple and white dahlia flower with a yellow centre",
  },

  // B) Seasonal flowers - summer
  {
    name: "Zinnia", localName: "जिनिया", scientificName: "Zinnia elegans",
    category: "seasonal", subcategory: "summer",
    shortDescription: "Bold daisy-like flowers that thrive in heat.",
    description: "Zinnias are fast-growing annuals with bold, daisy-like flowers in nearly every colour. They love heat and sun and attract butterflies.",
    care: { sunlight: sun, water: "Moderate, water at the base", season: "Summer", height: "30-90 cm" },
    basePrice: 70, imageQuery: "Zinnia elegans flowers", imageAlt: "Pink zinnia flower with a bumblebee",
  },
  {
    name: "Cosmos", localName: "कस्मोस", scientificName: "Cosmos bipinnatus",
    category: "seasonal", subcategory: "summer",
    shortDescription: "Airy, feathery plants with delicate daisy flowers.",
    description: "Cosmos is a light, airy annual with feathery foliage and delicate pink, white or magenta flowers on tall stems. It tolerates poor soil and is easy to grow.",
    care: { sunlight: sun, water: "Light, tolerates dryness", season: "Late summer to autumn", height: "0.6-1.5 m" },
    basePrice: 60, imageQuery: "Cosmos bipinnatus flowers", imageAlt: "Pink cosmos flowers against green foliage",
  },
  {
    name: "Sunflower", localName: "सूर्यमुखी", scientificName: "Helianthus annuus",
    category: "seasonal", subcategory: "summer",
    shortDescription: "Tall, golden blooms that follow the sun.",
    description: "Sunflowers are tall annuals with large, golden flower heads that turn toward the sun when young. The seeds are edible and loved by birds.",
    care: { sunlight: sun, water: "Deep, regular watering", season: "Summer", height: "1-3 m" },
    basePrice: 90, imageQuery: "Helianthus annuus sunflower", imageAlt: "Large yellow sunflower facing the sun", featured: true,
  },
  {
    name: "Portulaca", localName: "पोर्चुलाका", scientificName: "Portulaca grandiflora",
    category: "seasonal", subcategory: "summer",
    shortDescription: "Low succulent carpet of silky, bright flowers.",
    description: "Portulaca, or moss rose, is a low-growing succulent annual with silky flowers in vivid colours that open in sunshine. It handles heat and dry soil well.",
    care: { sunlight: sun, water: "Little; let soil dry out", season: "Summer", height: "10-20 cm" },
    basePrice: 60, imageQuery: "Portulaca grandiflora flowers", imageFile: "File:Portulaca grandiflora, Burdwan, 30032014 (6).jpg", imageAlt: "White double portulaca flower",
  },
  {
    name: "Salvia", localName: "साल्भिया", scientificName: "Salvia splendens",
    category: "seasonal", subcategory: "summer",
    shortDescription: "Upright spikes of vivid red tubular flowers.",
    description: "Salvia splendens forms upright spikes of vivid scarlet tubular flowers that attract hummingbirds and bees. It suits borders and large pots.",
    care: { sunlight: "Full sun to light shade", water: "Regular watering", season: "Summer to autumn", height: "30-60 cm" },
    basePrice: 80, imageQuery: "Salvia splendens red flowers", imageFile: "File:Salvia splendens in Dalat city (2).JPG", imageAlt: "Bed of red salvia flower spikes",
  },
  {
    name: "Vinca", localName: "सदाबहार", scientificName: "Catharanthus roseus",
    category: "seasonal", subcategory: "summer",
    shortDescription: "Glossy leaves with flat pink and white flowers all summer.",
    description: "Vinca, or Madagascar periwinkle, has glossy dark leaves and flat, five-petalled flowers in pink, white and red. It tolerates heat and keeps flowering through summer.",
    care: { sunlight: "Full sun to partial shade", water: "Light; avoid waterlogging", season: "Summer", height: "20-60 cm" },
    basePrice: 70, imageQuery: "Catharanthus roseus flowers", imageFile: "File:Catharanthus roseus 08806.JPG", imageAlt: "Pink vinca flowers with white centres",
  },

  // C) Ornamental & indoor
  {
    name: "Money Plant", localName: "मनी प्लान्ट", scientificName: "Epipremnum aureum",
    category: "indoor", subcategory: null,
    shortDescription: "Trailing heart-shaped leaves, very easy to grow indoors.",
    description: "Money plant, or pothos, is a trailing vine with heart-shaped, often yellow-marbled leaves. It tolerates low light and irregular watering and can grow in soil or in a jar of water.",
    care: { sunlight: bright + ", tolerates low light", water: "Water when top soil is dry", season: "All year", height: "Trails 1-3 m" },
    basePrice: 300, imageQuery: "Epipremnum aureum pothos plant", imageAlt: "Pothos vine with green and yellow heart-shaped leaves", featured: true,
  },
  {
    name: "Snake Plant", localName: "स्नेक प्लान्ट", scientificName: "Dracaena trifasciata",
    category: "indoor", subcategory: null,
    shortDescription: "Upright, sword-like leaves; nearly indestructible.",
    description: "Snake plant has stiff, upright, banded leaves and tolerates low light and long gaps between waterings, making it one of the easiest houseplants.",
    care: { sunlight: "Low to bright indirect light", water: "Water every 2-3 weeks", season: "All year", height: "0.3-1 m" },
    basePrice: 650, imageQuery: "Dracaena trifasciata Sansevieria plant", imageAlt: "Snake plant with tall upright striped leaves",
  },
  {
    name: "Areca Palm", localName: "एरेका पाम", scientificName: "Dypsis lutescens",
    category: "indoor", subcategory: null,
    shortDescription: "Feathery, arching fronds for bright rooms.",
    description: "Areca palm forms a clump of slender stems with feathery, arching fronds. It suits bright rooms and prefers evenly moist soil.",
    care: { sunlight: bright, water: "Keep evenly moist", season: "All year", height: "1-3 m indoors" },
    basePrice: 900, imageQuery: "Dypsis lutescens areca palm", imageFile: "File:Dypsis lutescens 02.jpg", imageAlt: "Areca palm in a white pot",
  },
  {
    name: "Monstera Deliciosa", localName: "मोन्स्टेरा", scientificName: "Monstera deliciosa",
    category: "indoor", subcategory: null,
    shortDescription: "Large split leaves with natural holes.",
    description: "Monstera deliciosa is a climbing aroid with large, glossy leaves that develop deep splits and holes as the plant matures. It likes a moss pole to climb.",
    care: { sunlight: bright, water: "Water when top soil is dry", season: "All year", height: "1-3 m indoors" },
    basePrice: 1400, imageQuery: "Monstera deliciosa leaves", imageAlt: "Monstera plant with large split glossy leaves", featured: true, plantOfTheMonth: true,
  },
  {
    name: "Peace Lily", localName: "पीस लिली", scientificName: "Spathiphyllum wallisii",
    category: "indoor", subcategory: null,
    shortDescription: "White spathes above dark glossy leaves.",
    description: "Peace lily has dark, glossy leaves and white, hood-like spathes. It tolerates lower light and droops when thirsty, then recovers after watering.",
    care: { sunlight: "Low to medium indirect light", water: "Keep lightly moist", season: "All year", height: "40-90 cm" },
    basePrice: 700, imageQuery: "Spathiphyllum wallisii peace lily", imageAlt: "White peace lily flower",
  },
  {
    name: "ZZ Plant", localName: "जेजे प्लान्ट", scientificName: "Zamioculcas zamiifolia",
    category: "indoor", subcategory: null,
    shortDescription: "Glossy, waxy leaves; thrives on neglect.",
    description: "The ZZ plant has thick, glossy leaflets on arching stems and stores water in underground rhizomes, so it tolerates low light and missed waterings.",
    care: { sunlight: "Low to bright indirect light", water: "Water every 2-3 weeks", season: "All year", height: "45-90 cm" },
    basePrice: 900, imageQuery: "Zamioculcas zamiifolia ZZ plant", imageAlt: "ZZ plants in pots",
  },
  {
    name: "Rubber Plant", localName: "रबर प्लान्ट", scientificName: "Ficus elastica",
    category: "indoor", subcategory: null,
    shortDescription: "Bold, glossy oval leaves on a sturdy stem.",
    description: "Ficus elastica has large, thick, glossy oval leaves, often deep green or burgundy. It grows into an upright indoor tree in bright light.",
    care: { sunlight: bright, water: "Water when top soil is dry", season: "All year", height: "1-2.5 m indoors" },
    basePrice: 800, imageQuery: "Ficus elastica rubber plant leaves", imageFile: "File:Ficus elastica 10zz.jpg", imageAlt: "Healthy rubber plant with large glossy dark leaves",
  },
  {
    name: "Fiddle Leaf Fig", localName: "फिडल लिफ फिग", scientificName: "Ficus lyrata",
    category: "indoor", subcategory: null,
    shortDescription: "Large violin-shaped leaves on a statement tree.",
    description: "Ficus lyrata has large, veined, violin-shaped leaves on an upright stem. It prefers bright light and a steady spot away from drafts.",
    care: { sunlight: bright, water: "Water when top inch is dry", season: "All year", height: "1-2 m indoors" },
    basePrice: 1300, imageQuery: "Ficus lyrata fiddle leaf fig", imageFile: "File:Fiddle leaf fig 2.jpg", imageAlt: "Fiddle leaf fig in a terracotta pot",
  },
  {
    name: "Croton", localName: "क्रोटन", scientificName: "Codiaeum variegatum",
    category: "indoor", subcategory: null,
    shortDescription: "Leaves splashed with red, orange, yellow and green.",
    description: "Croton is grown for its thick, glossy leaves patterned in red, orange, yellow and green. Bright light keeps the colours vivid.",
    care: { sunlight: "Bright light, some direct sun", water: "Keep soil lightly moist", season: "All year", height: "0.5-1.5 m" },
    basePrice: 550, imageQuery: "Codiaeum variegatum croton leaves", imageAlt: "Croton plant with red, yellow and green leaves",
  },
  {
    name: "Aglaonema", localName: "एग्लाओनिमा", scientificName: "Aglaonema commutatum",
    category: "indoor", subcategory: null,
    shortDescription: "Patterned leaves in green, silver or pink; low-light friendly.",
    description: "Aglaonema, or Chinese evergreen, has patterned leaves in green, silver, red and pink and adapts well to lower light.",
    care: { sunlight: "Low to medium indirect light", water: "Water when top soil is dry", season: "All year", height: "30-90 cm" },
    basePrice: 600, imageQuery: "Aglaonema plant leaves", imageFile: "File:Aglaonema Red Lipstick Plant.jpg", imageAlt: "Aglaonema with pink-edged green leaves in a planter",
  },
  {
    name: "Calathea", localName: "क्यालाथिया", scientificName: "Calathea ornata",
    category: "indoor", subcategory: null,
    shortDescription: "Striped leaves that fold up at night.",
    description: "Calatheas have boldly patterned leaves that fold upward at night. They prefer indirect light, humidity and soft water.",
    care: { sunlight: "Medium indirect light", water: "Keep evenly moist", season: "All year", height: "30-80 cm" },
    basePrice: 750, imageQuery: "Calathea ornata leaves", imageAlt: "Calathea leaf with white stripes on dark green",
  },
  {
    name: "Ferns", localName: "फर्न", scientificName: "Nephrolepis exaltata",
    category: "indoor", subcategory: null,
    shortDescription: "Lush, arching fronds that suit hanging baskets.",
    description: "Boston fern has lush, arching green fronds and suits hanging baskets and shaded corners. It prefers humidity and constant moisture.",
    care: { sunlight: "Bright indirect to partial shade", water: "Keep moist, never dry out", season: "All year", height: "40-90 cm" },
    basePrice: 450, imageQuery: "Nephrolepis exaltata Boston fern", imageAlt: "Fern clump growing on a forest floor",
  },
  {
    name: "Succulents & Cacti", localName: "सकुलेन्ट र क्याक्टस", scientificName: "Echeveria elegans",
    category: "indoor", subcategory: null,
    shortDescription: "Water-storing rosettes and spiny shapes for sunny sills.",
    description: "Succulents and cacti store water in their fleshy leaves or stems. Echeveria forms tidy rosettes; most need strong light and very little water.",
    care: { sunlight: "Bright light, some direct sun", water: "Water every 2-3 weeks", season: "All year", height: "5-30 cm" },
    basePrice: 450, imageQuery: "Echeveria elegans rosette", imageAlt: "Blue-green echeveria succulent rosette",
  },
  {
    name: "Bonsai", localName: "बोन्साई", scientificName: "Ficus microcarpa",
    category: "indoor", subcategory: null,
    shortDescription: "A miniature tree shaped through pruning and training.",
    description: "Bonsai is the art of growing a tree in a shallow pot and shaping it by pruning. Ficus microcarpa is a popular, forgiving choice with a thick trunk and small leaves.",
    care: { sunlight: bright, water: "Water when top soil is dry", season: "All year", height: "20-50 cm" },
    basePrice: 2500, imageQuery: "Ficus microcarpa bonsai", imageFile: "File:Ficus microcarpa bonsai Kiev.jpg", imageAlt: "Ficus bonsai tree with aerial roots on a stand",
  },

  // D) Fruit plants
  {
    name: "Mango", localName: "आँप", scientificName: "Mangifera indica",
    category: "fruit", subcategory: null,
    shortDescription: "Tropical fruit tree with sweet, juicy summer fruit.",
    description: "Mango is a large evergreen tree producing sweet, juicy fruit in summer. It needs warmth, full sun and deep soil, and grafted saplings fruit sooner.",
    care: { sunlight: sun, water: "Regular while young", season: "Plant in monsoon", height: "Up to 10 m, can be pruned" },
    basePrice: 600, imageQuery: "Mangifera indica mango tree fruit", imageFile: "File:Mallika (mango).jpg", imageAlt: "Green mango hanging from a branch", featured: true,
  },
  {
    name: "Lemon", localName: "कागती", scientificName: "Citrus limon",
    category: "fruit", subcategory: null,
    shortDescription: "Evergreen citrus with fragrant blossom and sour fruit.",
    description: "Lemon is a compact evergreen citrus with fragrant white blossom and tart yellow fruit. It grows well in large pots and sunny gardens.",
    care: { sunlight: sun, water: "Regular, well-drained", season: "Plant in spring or monsoon", height: "1.5-4 m" },
    basePrice: 500, imageQuery: "Citrus limon lemon tree fruit", imageFile: "File:Lemon tree full of Lemons, Burj Bhalaike.jpg", imageAlt: "Lemon tree full of yellow lemons",
  },
  {
    name: "Orange", localName: "सुन्तला", scientificName: "Citrus sinensis",
    category: "fruit", subcategory: null,
    shortDescription: "Sweet citrus fruit ripening in winter.",
    description: "Orange trees are evergreen citrus with glossy leaves, fragrant blossom and sweet fruit that ripens in the cool season. Good drainage and full sun are important.",
    care: { sunlight: sun, water: "Regular, well-drained", season: "Plant in spring or monsoon", height: "2-5 m" },
    basePrice: 550, imageQuery: "Citrus sinensis orange tree fruit", imageFile: "File:RIPING ORANGE.jpg", imageAlt: "Green oranges ripening on a branch",
  },
  {
    name: "Guava", localName: "अम्बा", scientificName: "Psidium guajava",
    category: "fruit", subcategory: null,
    shortDescription: "Hardy tree with fragrant, vitamin-rich fruit.",
    description: "Guava is a hardy small tree with fragrant fruit rich in vitamin C. It tolerates a range of soils and fruits within a few years.",
    care: { sunlight: sun, water: "Moderate", season: "Plant in monsoon", height: "3-6 m" },
    basePrice: 450, imageQuery: "Psidium guajava guava fruit tree", imageFile: "File:Close up of Fresh Guava Fruit on the Tree.jpg", imageAlt: "Green guava fruits on the tree",
  },
  {
    name: "Pomegranate", localName: "अनार", scientificName: "Punica granatum",
    category: "fruit", subcategory: null,
    shortDescription: "Drought-tolerant shrub with red flowers and ruby-seeded fruit.",
    description: "Pomegranate is a deciduous shrub with showy orange-red flowers and round fruit filled with juicy red seeds. It tolerates dry spells.",
    care: { sunlight: sun, water: "Moderate; tolerates dryness", season: "Plant in spring", height: "2-4 m" },
    basePrice: 500, imageQuery: "Punica granatum pomegranate fruit tree", imageFile: "File:Punica granatum (pomegranate), pomegranate shrub with an orange-red flower and rounding fruits (SaatPilot).jpg", imageAlt: "Pomegranate shrub with an orange flower and young fruit",
  },
  {
    name: "Avocado", localName: "एभोकाडो", scientificName: "Persea americana",
    category: "fruit", subcategory: null,
    shortDescription: "Evergreen tree with creamy, nutritious fruit.",
    description: "Avocado is an evergreen tree producing creamy, oil-rich fruit. It needs well-drained soil and protection from frost while young.",
    care: { sunlight: sun, water: "Regular, never waterlogged", season: "Plant in spring or monsoon", height: "3-10 m" },
    basePrice: 1000, imageQuery: "Persea americana avocado tree fruit", imageAlt: "Avocados hanging on an avocado tree",
  },
  {
    name: "Kiwi", localName: "किवी", scientificName: "Actinidia deliciosa",
    category: "fruit", subcategory: null,
    shortDescription: "Vigorous vine bearing fuzzy, tangy green fruit.",
    description: "Kiwi is a vigorous deciduous vine with fuzzy brown fruit and tangy green flesh. It needs a strong support and, usually, both male and female plants for fruiting.",
    care: { sunlight: "Full sun, shelter from wind", water: "Regular, never dry", season: "Plant in winter or early spring", height: "Climbs 4-8 m" },
    basePrice: 1200, imageQuery: "Actinidia deliciosa kiwifruit vine", imageFile: "File:Green kiwifruit on vines - almost ready for harvesting.jpg", imageAlt: "Kiwifruit hanging on the vine",
  },
  {
    name: "Litchi", localName: "लिची", scientificName: "Litchi chinensis",
    category: "fruit", subcategory: null,
    shortDescription: "Tropical tree with red, sweet, translucent-fleshed fruit.",
    description: "Litchi is an evergreen tree bearing clusters of rough red-skinned fruit with sweet, juicy white flesh. It does best in warm, humid areas with deep soil.",
    care: { sunlight: sun, water: "Regular, keep moist", season: "Plant in monsoon", height: "5-10 m" },
    basePrice: 900, imageQuery: "Litchi chinensis lychee fruit tree", imageFile: "File:Litchi chinensis190714mx.jpg", imageAlt: "Cluster of red lychee fruits",
  },
  {
    name: "Papaya", localName: "मेवा", scientificName: "Carica papaya",
    category: "fruit", subcategory: null,
    shortDescription: "Fast-growing tropical fruit tree that fruits in a year.",
    description: "Papaya is a fast-growing, single-stemmed tropical tree with large lobed leaves and sweet orange fruit. It needs warmth and sun, and is sensitive to frost and wet roots.",
    care: { sunlight: sun, water: "Regular, good drainage", season: "Plant in spring or monsoon", height: "2-5 m" },
    basePrice: 400, imageQuery: "Carica papaya tree fruit", imageAlt: "Papaya fruits hanging below the leaves of a papaya tree",
  },
  {
    name: "Dragon Fruit", localName: "ड्रागन फ्रुट", scientificName: "Selenicereus undatus",
    category: "fruit", subcategory: null,
    shortDescription: "Climbing cactus with striking pink fruit.",
    description: "Dragon fruit is a climbing cactus with large night-blooming flowers and pink-skinned fruit with speckled flesh. It needs a post or trellis for support.",
    care: { sunlight: sun, water: "Light; avoid waterlogging", season: "Plant in spring or monsoon", height: "Climbs 2-4 m" },
    basePrice: 700, imageQuery: "Selenicereus undatus dragon fruit pitaya", imageFile: "File:Hylocereus undatus no Boqueirão de Regino, Paratinga, janeiro de 2023.jpg", imageAlt: "Dragon fruit cactus with open flowers", featured: true,
  },
  {
    name: "Banana", localName: "केरा", scientificName: "Musa acuminata",
    category: "fruit", subcategory: null,
    shortDescription: "Large-leaved plant bearing sweet hanging fruit.",
    description: "Banana is a fast-growing herbaceous plant with huge paddle-shaped leaves. It fruits once per stem and sends up new suckers around the base.",
    care: { sunlight: sun, water: "Plenty of water", season: "Plant in monsoon", height: "2-5 m" },
    basePrice: 400, imageQuery: "Musa acuminata banana plant bunch", imageFile: "File:Starr-121108-1126-Musa x paradisiaca-Dwarf Namwa bunch on tree-Pali o Waipio-Maui (24901200700).jpg", imageAlt: "Bunch of green bananas on the plant",
  },
  {
    name: "Persimmon", localName: "हलुवाबेद", scientificName: "Diospyros kaki",
    category: "fruit", subcategory: null,
    shortDescription: "Deciduous tree with glowing orange autumn fruit.",
    description: "Persimmon is a deciduous tree whose orange fruit ripens in autumn after the leaves turn red and fall. It tolerates cool winters and likes deep, well-drained soil.",
    care: { sunlight: sun, water: "Moderate", season: "Plant in winter", height: "4-8 m" },
    basePrice: 800, imageQuery: "Diospyros kaki persimmon tree fruit", imageFile: "File:Diospyros kaki 20261004.jpg", imageAlt: "Persimmon tree with orange fruit beside a house",
  },
];
