// Quantities are examples for one recipe. Grains and pulses are cooked unless noted.
export const foods = {
  apple: ["Apple", "1 small"],
  pear: ["Pear", "1 small"],
  blueberries: ["Blueberries", "½ cup"],
  banana: ["Banana", "1 small"],
  avocado: ["Avocado", "½"],
  tomato: ["Tomatoes", "1 cup"],
  cucumber: ["Cucumber", "½ cup"],
  broccoli: ["Broccoli florets", "1 cup"],
  spinach: ["Baby spinach", "1 cup"],
  pepper: ["Red bell pepper", "1"],
  carrot: ["Carrots", "1 cup"],
  zucchini: ["Zucchini", "1 small"],
  lemon: ["Lemon", "½"],
  oats: ["Plain rolled oats", "½ cup dry"],
  quinoa: ["Quinoa", "½ cup cooked"],
  rice: ["Brown rice", "½ cup cooked"],
  pasta: ["Whole wheat pasta", "½ cup cooked"],
  beans: ["Black beans", "½ cup cooked"],
  chickpeas: ["Chickpeas", "½ cup cooked"],
  lentils: ["Lentils", "½ cup cooked"],
  tofu: ["Plain firm tofu", "100 g"],
  seeds: ["Unsalted pumpkin seeds", "2 tbsp"],
  egg: ["Eggs", "2"],
  yoghurt: ["Plain low-fat Greek yoghurt", "¾ cup"],
  salmon: ["Salmon fillet", "100 g"],
  chicken: ["Skinless chicken breast", "100 g"],
  olive: ["Olive oil", "1 tsp"],
  cinnamon: ["Ground cinnamon", "¼ tsp"],
  cumin: ["Ground cumin", "¼ tsp"],
  dill: ["Fresh dill", "1 tbsp"],
  garlic: ["Garlic", "1 clove"],
} as const;
export type Food = keyof typeof foods;
export const foodKeys = Object.keys(foods) as Food[];

export type Recipe = {
  name: string;
  minutes: number;
  ingredients: Food[];
  method: string;
};
function recipe(
  name: string,
  minutes: number,
  ingredients: Food[],
  method: string,
): Recipe {
  return { name, minutes, ingredients, method };
}

export const breakfasts = [
  recipe(
    "Blueberry oat bowl",
    10,
    ["oats", "blueberries", "yoghurt", "seeds"],
    "Simmer the oats in a cup of water until creamy. Spoon on the yoghurt and finish with blueberries and pumpkin seeds.",
  ),
  recipe(
    "Spinach & egg skillet",
    15,
    ["egg", "spinach", "tomato", "rice", "olive"],
    "Soften the tomatoes and spinach in the oil. Add the beaten eggs and gently scramble until set throughout (74°C). Serve over hot rice.",
  ),
  recipe(
    "Apple cinnamon quinoa",
    10,
    ["quinoa", "apple", "seeds", "cinnamon"],
    "Dice the apple. Simmer with cinnamon and a splash of water until soft. Stir through the hot quinoa and sprinkle with pumpkin seeds.",
  ),
  recipe(
    "Avocado & black bean bowl",
    10,
    ["avocado", "beans", "rice", "tomato", "lemon"],
    "Layer warm rice and beans with diced tomatoes. Mash the avocado with fresh lemon juice and spoon it over the bowl.",
  ),
  recipe(
    "Pear & yoghurt parfait",
    5,
    ["yoghurt", "pear", "oats", "cinnamon"],
    "Cook the oats according to the package. Layer with diced pear and plain yoghurt, then dust with cinnamon.",
  ),
  recipe(
    "Pepper & tofu scramble",
    15,
    ["tofu", "pepper", "spinach", "quinoa", "olive"],
    "Dice the pepper and soften it in oil. Crumble in the tofu, cook through and fold in the spinach until wilted. Serve with quinoa.",
  ),
  recipe(
    "Banana seed porridge",
    10,
    ["oats", "banana", "seeds", "cinnamon"],
    "Simmer the oats in a cup of water. Mash in half the banana. Top with the remaining slices, cinnamon and pumpkin seeds.",
  ),
  recipe(
    "Blueberry rice bowl",
    10,
    ["rice", "blueberries", "seeds", "pear"],
    "Heat rice with a splash of water. Stir in half the berries until they soften. Add sliced pear, the remaining berries and pumpkin seeds.",
  ),
  recipe(
    "Tomato & chickpea hash",
    15,
    ["tomato", "chickpeas", "spinach", "cumin", "olive"],
    "Warm the cumin in olive oil. Add diced tomatoes and chickpeas, crushing a few with a fork. Cook until thick, then wilt in the spinach.",
  ),
  recipe(
    "Warm pear & oat bowl",
    10,
    ["oats", "pear", "seeds", "cinnamon"],
    "Simmer the oats with chopped pear and a cup of water until tender. Add cinnamon and pumpkin seeds just before serving.",
  ),
];

export const mains = [
  recipe(
    "Lemon chickpea salad",
    10,
    ["chickpeas", "cucumber", "tomato", "quinoa", "lemon", "olive"],
    "Chop the cucumber and tomatoes. Toss with chickpeas and quinoa. Whisk lemon juice with the oil and drizzle over the salad.",
  ),
  recipe(
    "Dill salmon & broccoli",
    25,
    ["salmon", "broccoli", "rice", "lemon", "dill"],
    "Bake the salmon with lemon and dill at 200°C until its centre reaches 70°C. Steam the broccoli and serve with hot brown rice.",
  ),
  recipe(
    "Garlic chicken pasta",
    25,
    ["chicken", "pasta", "tomato", "spinach", "garlic", "olive"],
    "Sauté diced chicken in oil until the centre reaches 74°C. Add minced garlic, chopped tomatoes and spinach. Simmer briefly and toss with hot pasta.",
  ),
  recipe(
    "Roasted carrot & lentil bowl",
    30,
    ["carrot", "lentils", "spinach", "quinoa", "cumin", "olive"],
    "Slice the carrots and toss with cumin and oil. Roast at 200°C until tender, about 20 minutes. Layer over warm lentils, spinach and quinoa.",
  ),
  recipe(
    "Black bean stuffed peppers",
    30,
    ["beans", "pepper", "rice", "tomato", "cumin"],
    "Halve the pepper and remove the seeds. Fill with beans, rice, diced tomatoes and cumin. Bake at 200°C until the pepper softens and the filling is hot.",
  ),
  recipe(
    "Crisp tofu & greens",
    20,
    ["tofu", "broccoli", "spinach", "rice", "garlic", "olive"],
    "Brown cubed tofu in oil. Add garlic and broccoli with a splash of water. Cover until tender, fold in spinach and serve over rice.",
  ),
  recipe(
    "Avocado lentil salad",
    10,
    ["lentils", "avocado", "cucumber", "tomato", "lemon"],
    "Dice the avocado, cucumber and tomatoes. Gently toss with lentils and freshly squeezed lemon juice.",
  ),
  recipe(
    "Lemon chicken & quinoa",
    25,
    ["chicken", "quinoa", "zucchini", "pepper", "lemon", "olive"],
    "Cook sliced chicken in oil until the centre reaches 74°C. Add diced zucchini and pepper and cook until tender. Finish with lemon and serve with quinoa.",
  ),
  recipe(
    "Tomato lentil pasta",
    20,
    ["pasta", "tomato", "lentils", "garlic", "spinach"],
    "Simmer chopped tomatoes, garlic and lentils with a little water until saucy. Add the spinach and stir through hot pasta.",
  ),
  recipe(
    "Carrot & chickpea soup",
    25,
    ["carrot", "chickpeas", "cumin", "lemon", "olive"],
    "Soften sliced carrots in oil with cumin. Add chickpeas and a cup of water. Simmer until tender, mash to thicken and add a squeeze of lemon.",
  ),
  recipe(
    "Salmon cucumber bowl",
    25,
    ["salmon", "quinoa", "cucumber", "avocado", "dill", "lemon"],
    "Bake salmon at 200°C until the centre reaches 70°C. Flake over quinoa, diced cucumber and avocado. Finish with dill and lemon juice.",
  ),
  recipe(
    "Cumin bean skillet",
    15,
    ["beans", "carrot", "zucchini", "quinoa", "cumin", "olive"],
    "Sauté grated carrots and diced zucchini with oil and cumin until browned. Stir in black beans and quinoa and heat through.",
  ),
  recipe(
    "Dill & cucumber chicken salad",
    20,
    ["chicken", "cucumber", "yoghurt", "dill", "rice", "tomato"],
    "Poach the chicken in simmering water until the centre reaches 74°C. Slice and serve over rice, cucumber and tomatoes. Mix dill into the yoghurt for a dressing.",
  ),
  recipe(
    "Lemon tofu & zucchini",
    20,
    ["tofu", "zucchini", "carrot", "quinoa", "lemon", "olive"],
    "Cook thin zucchini and carrot strips in oil until tender. Add cubed tofu and heat through. Serve on quinoa with a squeeze of lemon.",
  ),
  recipe(
    "Broccoli egg rice",
    15,
    ["egg", "broccoli", "carrot", "rice", "olive"],
    "Cook chopped broccoli and grated carrots in oil until tender. Add rice and beaten eggs. Stir until hot and the eggs are fully set (74°C).",
  ),
  recipe(
    "Chickpea garden pasta",
    15,
    ["chickpeas", "zucchini", "tomato", "pasta", "lemon", "olive"],
    "Pan-roast zucchini and tomatoes in oil until soft. Stir in chickpeas and pasta, heat through and finish with lemon.",
  ),
  recipe(
    "Lentil & pepper soup",
    20,
    ["lentils", "pepper", "carrot", "tomato", "garlic"],
    "Simmer diced pepper, carrots, tomatoes and garlic in a cup of water until soft. Add lentils and heat through. Mash a few lentils to thicken.",
  ),
  recipe(
    "Broccoli & chickpea pilaf",
    20,
    ["broccoli", "chickpeas", "rice", "lemon", "garlic", "olive"],
    "Soften minced garlic in oil. Add broccoli and a splash of water. Cover until tender, then fold in rice and chickpeas. Heat through and add lemon.",
  ),
  recipe(
    "Black bean & quinoa salad",
    10,
    ["beans", "quinoa", "cucumber", "pepper", "avocado", "lemon"],
    "Dice the vegetables and avocado. Toss with quinoa and black beans. Dress with lemon juice just before serving.",
  ),
  recipe(
    "Roast vegetable lentils",
    30,
    ["lentils", "broccoli", "zucchini", "rice", "olive", "garlic"],
    "Toss broccoli, sliced zucchini and garlic with oil. Roast at 200°C until tender, about 20 minutes. Serve with warm lentils and rice.",
  ),
];
