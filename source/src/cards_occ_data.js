'use strict';
/* Occupations: 48 base (1+/3+/4+) + 48 expansion (5+). Text transcribed from mod card images (some via OCR + manual fix). idx = position in mod sheet (occA=076/078?, occB). */
(function(root){
const OCC_DATA=[
 {
  "id": "B107",
  "idx": 0,
  "deck": "occA",
  "name": "Manservant",
  "players": "1+",
  "text": "Once you live in a stone house, place 3 food on each remaining round space. At the start of these rounds, you get the food."
 },
 {
  "id": "A087",
  "idx": 1,
  "deck": "occA",
  "name": "Conservator",
  "players": "1+",
  "text": "You can renovate your wooden house directly to stone without renovating it to clay first."
 },
 {
  "id": "A120",
  "idx": 2,
  "deck": "occA",
  "name": "Clay Hut Builder",
  "players": "1+",
  "text": "Once you no longer live in a wooden house, place 2 clay on each of the next 5 round spaces. At the start of these rounds, you get the clay."
 },
 {
  "id": "B114",
  "idx": 3,
  "deck": "occA",
  "name": "Childless",
  "players": "1+",
  "text": "At the start of each round, if you have at least 3 rooms but only 2 people, you get 1 food and 1 crop of your choice (grain or vegetable)."
 },
 {
  "id": "A125",
  "idx": 4,
  "deck": "occA",
  "name": "Priest",
  "players": "1+",
  "text": "When you play this card, if you live in a clay house with exactly 2 rooms, you immediately get 3 clay, 2 reed, and 2 stone."
 },
 {
  "id": "A086",
  "idx": 5,
  "deck": "occA",
  "name": "Animal Tamer",
  "players": "1+",
  "text": "When you play this card, you immediately get your choice of 1 wood or 1 grain. Instead of just 1 animal total, you can keep any 1 animal in each room of your house."
 },
 {
  "id": "A088",
  "idx": 6,
  "deck": "occA",
  "name": "Hedge Keeper",
  "players": "1+",
  "text": "Each time you take a \"Build Fences\" action, you do not have to pay wood for 3 of the fences you build."
 },
 {
  "id": "A090",
  "idx": 7,
  "deck": "occA",
  "name": "Plow Driver",
  "players": "1+",
  "text": "Once you live in a stone house, at the start of each round, you can pay 1 food to plow 1 field."
 },
 {
  "id": "A092",
  "idx": 8,
  "deck": "occA",
  "name": "Adoptive Parents",
  "players": "1+",
  "text": "For 1 food, you can take an action with offspring in the same round you get it. If you do, the offspring does not count as \"newborn\"."
 },
 {
  "id": "A098",
  "idx": 9,
  "deck": "occA",
  "name": "Stable Architect",
  "players": "1+",
  "text": "During scoring, you get 1 bonus point for each unfenced stable in your farmyard."
 },
 {
  "id": "A102",
  "idx": 10,
  "deck": "occA",
  "name": "Grocer",
  "players": "1+",
  "text": "Pile the following goods on this card as shown in the illustration (top to bottom: wood, grain, reed, stone, vegetable, clay, reed, vegetable). At any time, you can buy the top good for 1 food."
 },
 {
  "id": "A108",
  "idx": 11,
  "deck": "occA",
  "name": "Mushroom Collector",
  "players": "1+",
  "text": "Immediately after each time you use a wood accumulation space, you can exchange 1 wood for 2 food. If you do, place the wood on the accumulation space."
 },
 {
  "id": "A110",
  "idx": 12,
  "deck": "occA",
  "name": "Roughcaster",
  "players": "1+",
  "text": "Each time you build at least 1 clay room or renovate your house from clay to stone, you also get 3 food."
 },
 {
  "id": "A111",
  "idx": 13,
  "deck": "occA",
  "name": "Wall Builder",
  "players": "1+",
  "text": "Each time you build at least 1 room, you can place 1 food on each of the next 4 round spaces. At the start of these rounds, you get the food."
 },
 {
  "id": "A112",
  "idx": 14,
  "deck": "occA",
  "name": "Scythe Worker",
  "players": "1+",
  "text": "When you play this card, you immediately get 1 grain. In the field phase of each harvest, you can harvest 1 additional grain from each of your grain fields."
 },
 {
  "id": "A114",
  "idx": 15,
  "deck": "occA",
  "name": "Seasonal Worker",
  "players": "1+",
  "text": "Each time you use the \"Day Laborer\" action space, you get 1 additional grain. From round 6 on, you can choose to get 1 vegetable instead."
 },
 {
  "id": "A116",
  "idx": 16,
  "deck": "occA",
  "name": "Wood Cutter",
  "players": "1+",
  "text": "Each time you use a wood accumulation space, you get 1 additional wood."
 },
 {
  "id": "A119",
  "idx": 17,
  "deck": "occA",
  "name": "Firewood Collector",
  "players": "1+",
  "text": "Each time you use the \"Farmland\", \"Grain Seeds\", \"Grain Utilization\", or \"Cultivation\" action space, at the end of that turn, you get 1 wood."
 },
 {
  "id": "A123",
  "idx": 18,
  "deck": "occA",
  "name": "Frame Builder",
  "players": "1+",
  "text": "Each time you build a room/renovate, but only once per room/action, you can replace exactly 2 clay or 2 stone with 1 wood."
 },
 {
  "id": "A133",
  "idx": 19,
  "deck": "occA",
  "name": "Braggart",
  "players": "3+",
  "text": "During the scoring, you get 2/3/4/5/7/9 bonus points for having at least 5/6/7/8/9/10 improvements in front of you."
 },
 {
  "id": "A138",
  "idx": 20,
  "deck": "occA",
  "name": "Harpooner",
  "players": "3+",
  "text": "Each time you use the \"Fishing\" accumulation space, you can also pay 1 wood to get 1 food for each person you have, and 1 reed."
 },
 {
  "id": "A143",
  "idx": 21,
  "deck": "occA",
  "name": "Stonecutter",
  "players": "3+",
  "text": "Every improvement, room, and renovation costs you 1 stone less."
 },
 {
  "id": "A155",
  "idx": 22,
  "deck": "occA",
  "name": "Conjurer",
  "players": "4+",
  "text": "Each time you use the \"Traveling Players\" accumulation space, you get an additional 1 wood and 1 grain."
 },
 {
  "id": "A165",
  "idx": 23,
  "deck": "occA",
  "name": "Pig Breeder",
  "players": "4+",
  "text": "When you play this card, you immediately get 1 wild boar. Your wild boar breed at the end of round 12 (if there is room for the new wild boar)."
 },
 {
  "id": "B087",
  "idx": 24,
  "deck": "occA",
  "name": "Cottager",
  "players": "1+",
  "text": "Each time you use the \"Day Laborer\" action space, you can also either build exactly 1 room or renovate your house. Either way, you have to pay the cost."
 },
 {
  "id": "B089",
  "idx": 25,
  "deck": "occA",
  "name": "Groom",
  "players": "1+",
  "text": "When you play this card, you immediately get 1 wood. Once you live in a stone house, at the start of each round, you can build exactly 1 stable for 1 wood."
 },
 {
  "id": "B091",
  "idx": 26,
  "deck": "occA",
  "name": "Assistant Tiller",
  "players": "1+",
  "text": "Each time you use the \"Day Laborer\" action space, you can also plow 1 field."
 },
 {
  "id": "B095",
  "idx": 27,
  "deck": "occA",
  "name": "Master Bricklayer",
  "players": "1+",
  "text": "Each time you build a major improvement, reduce the stone cost by the number of rooms you have built onto your initial house."
 },
 {
  "id": "B097",
  "idx": 28,
  "deck": "occA",
  "name": "Scholar",
  "players": "1+",
  "text": "Once you live in a stone house, at the start of each round, you can play an occupation for an occupation cost of 1 food, or a minor improvement (by paying its cost)."
 },
 {
  "id": "B098",
  "idx": 29,
  "deck": "occA",
  "name": "Organic Farmer",
  "players": "1+",
  "text": "During the scoring, you get 1 bonus point for each pasture containing at least 1 animal while having unused capacity for at least three more animals."
 },
 {
  "id": "B099",
  "idx": 30,
  "deck": "occA",
  "name": "Tutor",
  "players": "1+",
  "text": "During scoring, you get 1 bonus point for each occupation played after this one."
 },
 {
  "id": "B102",
  "idx": 31,
  "deck": "occA",
  "name": "Consultant",
  "players": "1+",
  "text": "When you play this card in a 1-/2-/3-/4-player game, you immediately get 2 grain/3 clay/2 reed/2 sheep."
 },
 {
  "id": "B104",
  "idx": 32,
  "deck": "occA",
  "name": "Sheep Walker",
  "players": "1+",
  "text": "At any time, you can exchange 1 sheep for either 1 wild boar, 1 vegetable, or 1 stone."
 },
 {
  "id": "B108",
  "idx": 33,
  "deck": "occA",
  "name": "Oven Firing Boy",
  "players": "1+",
  "text": "Each time you use a wood accumulation space, you get an additional \"Bake Bread\" action."
 },
 {
  "id": "B109",
  "idx": 34,
  "deck": "occA",
  "name": "Paper Maker",
  "players": "1+",
  "text": "Immediately before playing each occupation after this one, you can pay 1 wood total to get 1 food for each occupation you have in front of you."
 },
 {
  "id": "B118",
  "idx": 35,
  "deck": "occA",
  "name": "Small-Scale Farmer",
  "players": "1+",
  "text": "As long as you live in a house with exactly 2 rooms, at the start of each round, you get 1 wood."
 },
 {
  "id": "B121",
  "idx": 36,
  "deck": "occA",
  "name": "Geologist",
  "players": "1+",
  "text": "Each time you use the \"Forest\" or \"Reed Bank\" accumulation space, you also get 1 clay. In games with 3 or more players, this also applies to the \"Clay Pit\"."
 },
 {
  "id": "B123",
  "idx": 37,
  "deck": "occA",
  "name": "Roof Ballaster",
  "players": "1+",
  "text": "When you play this card, you can immediately pay 1 food to get 1 stone for each room you have."
 },
 {
  "id": "B126",
  "idx": 38,
  "deck": "occA",
  "name": "Carpenter",
  "players": "1+",
  "text": "Every new room only costs you 3 of the appropriate building resource and 2 reed (e.g. if you live in a wooden house, 3 wood and 2 reed)."
 },
 {
  "id": "B136",
  "idx": 39,
  "deck": "occA",
  "name": "House Steward",
  "players": "3+",
  "text": "When you play this card with 1/3/6/9 complete rounds left to play, you immediately get 1/2/3/4 wood. During scoring, each player with the most rooms gets 3 bonus points."
 },
 {
  "id": "B142",
  "idx": 40,
  "deck": "occA",
  "name": "Greengrocer",
  "players": "3+",
  "text": "Each time you use the \"Grain Seeds\" action space, you also get 1 vegetable."
 },
 {
  "id": "B145",
  "idx": 41,
  "deck": "occA",
  "name": "Brushwood Collector",
  "players": "3+",
  "text": "Each time you renovate or build a room, you can replace the required 1 or 2 reed with a total of 1 wood."
 },
 {
  "id": "B156",
  "idx": 42,
  "deck": "occA",
  "name": "Storehouse Keeper",
  "players": "4+",
  "text": "Each time you use the \"Resource Market\" action space, you also get your choice of 1 clay or 1 grain."
 },
 {
  "id": "B163",
  "idx": 43,
  "deck": "occA",
  "name": "Pastor",
  "players": "4+",
  "text": "Once you are the only player to live in a house with only 2 rooms, you immediately get 3 wood, 2 clay, 1 reed, and 1 stone (only once)."
 },
 {
  "id": "B164",
  "idx": 44,
  "deck": "occA",
  "name": "Sheep Whisperer",
  "players": "4+",
  "text": "Add 2, 5, 8, and 10 to the current round and place 1 sheep on each corresponding round space. At the start of these rounds, you get the sheep."
 },
 {
  "id": "B166",
  "idx": 45,
  "deck": "occA",
  "name": "Cattle Feeder",
  "players": "4+",
  "text": "Each time you use the \"Grain Seeds\" action space, you can also buy 1 cattle for 1 food."
 },
 {
  "id": "A147",
  "idx": 46,
  "deck": "occA",
  "name": "Animal Dealer",
  "players": "3+",
  "text": "Each time you use the \"Sheep Market\", \"Pig Market\", or \"Cattle Market\" accumulation space, you can buy 1 additional animal of the respective type for 1 food."
 },
 {
  "id": "A160",
  "idx": 47,
  "deck": "occA",
  "name": "Lutenist",
  "players": "4+",
  "text": "Each time another player uses the \"Traveling Players\" accumulation space, you get 1 food and 1 wood. Immediately after, you can buy exactly 1 vegetable for 2 food."
 },
 {
  "id": "A169",
  "idx": 0,
  "deck": "occB",
  "name": "Off-Siter",
  "players": "5+",
  "text": "Once the total printed building cost of all the major improvements you have is at least 9 building resources, this card provides room for 1 person for the rest of the game."
 },
 {
  "id": "A170",
  "idx": 1,
  "deck": "occB",
  "name": "Hayward",
  "players": "5+",
  "text": "You can build fences at any time without placing a person. (This is not considered a \"\"Build Fences''action.)"
 },
 {
  "id": "A171",
  "idx": 2,
  "deck": "occB",
  "name": "Sidekick",
  "players": "5+",
  "text": "Immediately after each time you place a person on an action space card, you can pay 1 food to place another person on the card immediately left to it (and so on)."
 },
 {
  "id": "A172",
  "idx": 3,
  "deck": "occB",
  "name": "Boat Painter",
  "players": "5+",
  "text": "At the end of each work phase, if both the \"Fishing\" and \"Traveling Players\" accumulation spaces are occupied, you get your choice of 1 grain or 2 food."
 },
 {
  "id": "A173",
  "idx": 4,
  "deck": "occB",
  "name": "Clay Thief",
  "players": "5+",
  "text": "Once this game, at the start of a work phase of your choice, you can turn this card face down to get all of the clay on the \"Hollow\" action space."
 },
 {
  "id": "A174",
  "idx": 5,
  "deck": "occB",
  "name": "Master Hora",
  "players": "5+",
  "text": "Immediately before each time you place a person on an action space with the [farmer] symbol on the game board extension, you can buy 1 vegetable for 1 food."
 },
 {
  "id": "A175",
  "idx": 6,
  "deck": "occB",
  "name": "Hollow Gardener",
  "players": "5+",
  "text": "Each time you take at least 3 clay from the \"Hollow\" accumulation space, you also get 1 grain. If you take at least 6 clay from it, you also get 1 vegetable (instead of grain)."
 },
 {
  "id": "A176",
  "idx": 7,
  "deck": "occB",
  "name": "Wheelmaker",
  "players": "5+",
  "text": "When you play this card, if you have another occupation in play and more wood than all other players combined, you immediately get wood from the general supply until you have 15 wood."
 },
 {
  "id": "A177",
  "idx": 8,
  "deck": "occB",
  "name": "Middleman",
  "players": "5+",
  "text": "Place 1 stone and 1 food on all action spaces with the [farmer] symbol on the game board extension. Next time you place a person on them, you get the goods."
 },
 {
  "id": "A178",
  "idx": 9,
  "deck": "occB",
  "name": "Carpenter's Boy",
  "players": "5+",
  "text": "Each time another player builds a room, you immediately get 1 wood."
 },
 {
  "id": "A179",
  "idx": 10,
  "deck": "occB",
  "name": "Mountain Shepherd",
  "players": "5+",
  "text": "Each time you use either \"Quarry\" accumulation space, you immediately get an additional 1 sheep from the general supply."
 },
 {
  "id": "A180",
  "idx": 11,
  "deck": "occB",
  "name": "Animal Brander",
  "players": "5+",
  "text": "Each time you use the \"Animal Market\" action space, you can pay 1 food to use the same option twice (instead of once)."
 },
 {
  "id": "B169",
  "idx": 12,
  "deck": "occB",
  "name": "Livestock Sustainer",
  "players": "5+",
  "text": "For each major improvement built by the other players, you can keep 1 animal on this card (max. 8). You can keep different types here."
 },
 {
  "id": "B170",
  "idx": 13,
  "deck": "occB",
  "name": "Corral Builder",
  "players": "5+",
  "text": "When the \"Pig Market\" and \"Cattle Market\" action space cards are each revealed (and placed on the round space), you can immediately fence exactly 1 farmyard space without paying wood."
 },
 {
  "id": "B171",
  "idx": 14,
  "deck": "occB",
  "name": "Greenhouse Builder",
  "players": "5+",
  "text": "This is an action space for you only. It provides a choice of \"Fencing\", \"House Redevelopment\", or \"Vegetable Seeds\" if the corresponding action space is already in play."
 },
 {
  "id": "B172",
  "idx": 15,
  "deck": "occB",
  "name": "Cattle Caregiver",
  "players": "5+",
  "text": "At the start of each round, if 3/4/5+ players each have at least 1 cattle, you get 1/2/3 food."
 },
 {
  "id": "B173",
  "idx": 16,
  "deck": "occB",
  "name": "Sweeper",
  "players": "5+",
  "text": "Each time you use an action space with the [farmer] symbol, place 1 food on this card. Once this game, you can turn this card face down to get the food on it."
 },
 {
  "id": "B174",
  "idx": 17,
  "deck": "occB",
  "name": "Riverbank Gardener",
  "players": "5+",
  "text": "Each time you use the \"Riverbank Forest\" accumulation space, you also get 1 vegetable."
 },
 {
  "id": "B175",
  "idx": 18,
  "deck": "occB",
  "name": "Field Overseer",
  "players": "5+",
  "text": "Each time the other players harvest grain from at least 3/4/6 fields combined, you get 1 food/grain/vegetable."
 },
 {
  "id": "B176",
  "idx": 19,
  "deck": "occB",
  "name": "Village Idiot",
  "players": "5+",
  "text": "The Village Idiot is your lone occupation. Each time another player uses the \"Meeting Place\" action space, you get 1 wood and 1 food."
 },
 {
  "id": "B177",
  "idx": 20,
  "deck": "occB",
  "name": "Stone Clawer",
  "players": "5+",
  "text": "Each time you plow at least 1 field, you also get 1 stone."
 },
 {
  "id": "B178",
  "idx": 21,
  "deck": "occB",
  "name": "Tag-Along",
  "players": "5+",
  "text": "Immediately after each time another player uses the \"Resource Market\" action space, you can also place a person there to take the action as well."
 },
 {
  "id": "B179",
  "idx": 22,
  "deck": "occB",
  "name": "Wild Boar Hunter",
  "players": "5+",
  "text": "In the returning home phase of each round, if at least 3 wood accumulation spaces are occupied, you can pay 1 wood to get 1 wild boar."
 },
 {
  "id": "B180",
  "idx": 23,
  "deck": "occB",
  "name": "Game Teaser",
  "players": "5+",
  "text": "Each time you take 1/2/3 food from a food accumulation space, you also get 1 cattle/wild boar/sheep."
 },
 {
  "id": "C169",
  "idx": 24,
  "deck": "occB",
  "name": "Fast Mason",
  "players": "5+",
  "text": "Immediately after each time you use a clay/stone accumulation space, you can renovate your house to clay/stone without paying reed."
 },
 {
  "id": "C170",
  "idx": 25,
  "deck": "occB",
  "name": "Amateur Fencer",
  "players": "5+",
  "text": "When you play this card, if you have no pastures yet, you can immediately fence exactly 1 space in your farmyard without paying wood for the fences."
 },
 {
  "id": "C171",
  "idx": 26,
  "deck": "occB",
  "name": "Young Artist",
  "players": "5+",
  "text": "In the returning home phase of each round, you can pay 1 food to either take a \"Minor Improvement\" action or to draw 2 new minor improvements."
 },
 {
  "id": "C172",
  "idx": 27,
  "deck": "occB",
  "name": "Field Counter",
  "players": "5+",
  "text": "Each time another player plows a field, place 1 food on this card. Once this game, you can turn this card face down to get the food on it."
 },
 {
  "id": "C173",
  "idx": 28,
  "deck": "occB",
  "name": "Top-Outer",
  "players": "5+",
  "text": "Each time the \"House Building\" action space on the game board extension is used, you get all of the food from the \"Traveling Players\" accumulation space."
 },
 {
  "id": "C174",
  "idx": 29,
  "deck": "occB",
  "name": "Stone Custodian",
  "players": "5+",
  "text": "At the end of each work phase, if 1 stone accumulation space has stone left, you get 1 grain. If 2 stone accumulation spaces have stone left, you get 1 vegetable instead."
 },
 {
  "id": "C175",
  "idx": 30,
  "deck": "occB",
  "name": "Village Teacher",
  "players": "5+",
  "text": "Immediately after each time you use a \"Lessons\" action space, if this is the 1st/2nd/3rd occupied \"Lessons\" action space that round, you get 1 food/grain/vegetable."
 },
 {
  "id": "C176",
  "idx": 31,
  "deck": "occB",
  "name": "Cleanacre",
  "players": "5+",
  "text": "Each time you use the \"Farmland\", \"Cultivation\", or \"Farming Supplies\" action space (the latter only being available with 6 players), you also get 2 clay."
 },
 {
  "id": "C177",
  "idx": 32,
  "deck": "occB",
  "name": "Mountain Hiker",
  "players": "5+",
  "text": "Immediately after each time you use an accumulation space on the game board extension, you can buy 1 stone for 1 food."
 },
 {
  "id": "C178",
  "idx": 33,
  "deck": "occB",
  "name": "On-Site Reverend",
  "players": "5+",
  "text": "At the start of each harvest, you get 1 building resource of your choice."
 },
 {
  "id": "C179",
  "idx": 34,
  "deck": "occB",
  "name": "Bovine Pioneer",
  "players": "5+",
  "text": "Each time you create at least one new pasture from unfenced farmyard spaces, you get 1 cattle."
 },
 {
  "id": "C180",
  "idx": 35,
  "deck": "occB",
  "name": "Trapper",
  "players": "5+",
  "text": "Each time after you use a wood accumulation space, if this is the 2nd/3rd/4th occupied wood accumulation space that round, you can buy 1 sheep/wild boar/cattle for 1 food."
 },
 {
  "id": "D169",
  "idx": 36,
  "deck": "occB",
  "name": "Plowsmith",
  "players": "5+",
  "text": "Each time another player takes at least 4 wood from an accumulation space, you can immediately pay 1 food to plow 1 field."
 },
 {
  "id": "D170",
  "idx": 37,
  "deck": "occB",
  "name": "Fold Builder",
  "players": "5+",
  "text": "This card is an action space for all. It provides a \"Build Fences\" action and then 1 sheep. If another player uses it, they must first pay you 1 food."
 },
 {
  "id": "D171",
  "idx": 38,
  "deck": "occB",
  "name": "Senior Teacher",
  "players": "5+",
  "text": "Each time another player pays food on a \"Lessons\" action space, you get exactly 1 of that food."
 },
 {
  "id": "D172",
  "idx": 39,
  "deck": "occB",
  "name": "Putcher Maker",
  "players": "5+",
  "text": "At any time, you can exchange 1 reed for 2 food."
 },
 {
  "id": "D173",
  "idx": 40,
  "deck": "occB",
  "name": "Town Clerk",
  "players": "5+",
  "text": "Each time a major improvement is built, place 1 food on this card. Once this game, you can turn this card face down to get the food on it."
 },
 {
  "id": "D174",
  "idx": 41,
  "deck": "occB",
  "name": "Loess Gardener",
  "players": "5+",
  "text": "Each time you use the \"Clay Pit\" accumulation space, you can also buy 1 vegetable for 1 food."
 },
 {
  "id": "D175",
  "idx": 42,
  "deck": "occB",
  "name": "Countryman",
  "players": "5+",
  "text": "Each time any player (including you) takes a \"Renovation\" action on an action space, you can sow crops in exactly 1 field."
 },
 {
  "id": "D176",
  "idx": 43,
  "deck": "occB",
  "name": "Woodshacker",
  "players": "5+",
  "text": "In the work phase of each round, the first and the second time you use a wood accumulation space, you also get 1 and 2 clay, respectively."
 },
 {
  "id": "D177",
  "idx": 44,
  "deck": "occB",
  "name": "Graduate",
  "players": "5+",
  "text": "When you play this card, you immediately pay 1 food. If you do, you get 2 stone and 2 reed."
 },
 {
  "id": "D178",
  "idx": 45,
  "deck": "occB",
  "name": "Substitute Teacher",
  "players": "5+",
  "text": "Each time all three \"Lessons\" action spaces are occupied, you can use this card with a person to get your choice of 1 building resource or 1 crop of each type."
 },
 {
  "id": "D179",
  "idx": 46,
  "deck": "occB",
  "name": "Bullcatcher",
  "players": "5+",
  "text": "When both action spaces on round spaces 3 and 6 are occupied, you can use this card with a person to get 1 cattle and 2 food."
 },
 {
  "id": "D180",
  "idx": 47,
  "deck": "occB",
  "name": "Part-Time Worker",
  "players": "5+",
  "text": "Each time you use an accumulation space with exactly 2/4/6 goods on it, you can leave 1/2/3 goods on the space. If you do, you get 1 sheep/wild boar/cattle."
 }
];
const api={OCC_DATA};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.AgricolaOccData=api;
})(typeof self!=='undefined'?self:this);
