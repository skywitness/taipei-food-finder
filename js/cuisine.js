// 料理分類。k 是代碼，tags 對應 OpenStreetMap 的 cuisine，name 用來從店名判斷。
export const GROUPS = [
  ['台灣與中式', [
    ['taiwanese', '台菜', 'taiwanese|local|regional', /台菜|臺菜|合菜|客家|辦桌/],
    ['snack', '小吃麵飯', 'noodle|noodles|rice|soup|soy_milk_rice|goose|braised_pork_rice|oyster_vermicelli', /小吃|麵線|滷肉飯|魯肉飯|肉燥飯|肉羹|魚羹|羹|鵝肉|鴨肉|雞肉飯|米粉|粿|蚵仔|臭豆腐|鹹酥雞|鹽酥雞|麵店|麵館|乾麵|涼麵|意麵|切仔麵|擔仔麵|鬍鬚張|水煎包|肉圓|碗粿|刀削麵/],
    ['bento', '便當快炒', 'bento|stir_fry', /便當|自助餐|快炒|熱炒|池上|燒臘|快餐/],
    ['hotpot', '火鍋', 'hot_pot|hotpot|shabu-shabu|shabu_shabu|sukiyaki', /鍋|涮|羊肉爐|薑母鴨|麻辣燙/],
    ['beefnoodle', '牛肉麵', 'beef_noodle|beef_noodles|beef', /牛肉麵|牛肉湯|牛肉拉麵/],
    ['dumpling', '餃子包子', 'dumpling|dumplings|xiaolongbao|potstickers|baozi', /餃|鍋貼|小籠|湯包|包子|鼎泰豐|餛飩/],
    ['cantonese', '港式粵菜', 'cantonese|dim_sum|hong_kong|dimsum', /港式|粵|茶餐廳|點心|飲茶|冰室|添好運/],
    ['chinese', '其他中菜', 'chinese|sichuan|szechuan|hunan|shanghai|shandong|xinjiang|mongolian|beijing', /川菜|四川|湘菜|江浙|上海|北平|北方|新疆|雲南|餐館|重慶/],
  ]],
  ['日韓', [
    ['japanese', '日本料理', 'japanese|udon|soba|donburi|tempura|teppanyaki|okonomiyaki|kaiseki|unagi|onigiri', /日本料理|日式|割烹|食堂|烏龍麵|丼|定食|鐵板燒|天婦羅|鰻/],
    ['sushi', '壽司', 'sushi', /壽司|寿司|すし|鮨|sushi/i],
    ['ramen', '拉麵', 'ramen', /拉麵|ラーメン|ramen|らーめん|一蘭/i],
    ['izakaya', '居酒屋串燒', 'izakaya|yakitori|kushikatsu', /居酒屋|酒場|串燒|串焼|焼鳥|燒鳥|串炸/],
    ['yakiniku', '燒肉烤肉', 'yakiniku|barbecue|bbq|grill|korean_bbq|korean_barbecue', /燒肉|焼肉|燒烤|烤肉|炭火|碳烤/],
    ['tonkatsu', '豬排咖哩', 'tonkatsu|curry|japanese_curry|katsudon', /豬排|咖哩|カレー|勝博殿|curry/i],
    ['korean', '韓式', 'korean', /韓式|韓國|韓|豆腐煲|銅盤|korea/i],
  ]],
  ['東南亞與南亞', [
    ['thai', '泰式', 'thai', /泰式|泰國|泰|thai/i], ['vietnamese', '越南', 'vietnamese|pho', /越南|越式|河粉/],
    ['sea', '星馬印尼緬甸', 'malaysian|indonesian|singaporean|burmese|filipino|southeast_asian', /南洋|馬來|印尼|新加坡|緬甸|肉骨茶|星馬|叻沙/],
    ['indian', '印度', 'indian|nepalese|pakistani|tandoori', /印度|尼泊爾|巴基斯坦|india/i],
  ]],
  ['西式', [
    ['italian', '義式披薩', 'italian|pizza|pasta', /義大利|義式|披薩|比薩|pizza|pasta|達美樂|必勝客|拿坡里/i],
    ['burger', '漢堡速食', 'burger|fries|hot_dog|chicken|fried_chicken|wings', /漢堡|burger|麥當勞|摩斯|肯德基|炸雞|subway|丹丹/i],
    ['american', '美式', 'american|diner|tex-mex', /美式|diner|TGI/i],
    ['steak', '牛排', 'steak_house|steak', /牛排|steak/i],
    ['euro', '法西德等歐陸', 'french|spanish|german|european|mediterranean|greek|portuguese|russian|tapas|austrian|swiss|british|belgian|western', /法式|法國|西班牙|德國|地中海|歐式|bistro|餐酒館/i],
    ['mexican', '墨西哥中東', 'mexican|turkish|kebab|arab|lebanese|middle_eastern|persian|moroccan|falafel', /墨西哥|土耳其|沙威瑪|taco|中東|kebab/i],
    ['sandwich', '三明治沙拉', 'sandwich|salad|bagel|brunch|wrap|poke', /三明治|沙拉|貝果|吐司|早午餐|brunch/i],
  ]],
  ['飲食需求與形式', [
    ['vegetarian', '素食蔬食', 'vegetarian|vegan', /素食|蔬食|素|vegan|vegetarian|蓮/i], ['seafood', '海鮮', 'seafood|fish|crab|oyster|shrimp', /海鮮|海產|魚|蝦|蟹/],
    ['buffet', '吃到飽', 'buffet', /吃到飽|buffet|自助百匯|饗食|漢來海港/i], ['breakfast', '早餐', 'breakfast', /早餐|早點|豆漿|晨間|美而美|麥味登|弘爺|飯糰|蛋餅|燒餅/],
  ]],
  ['咖啡、甜點與酒', [
    ['coffee', '咖啡', 'coffee_shop|coffee|cafe', /咖啡|coffee|caf[eé]|星巴克|路易莎|cama/i], ['tea', '茶飲', 'bubble_tea|tea|drinks|juice|beverages', /茶|飲料|果汁|豆花店|50嵐|清心|可不可/],
    ['dessert', '甜點冰品', 'dessert|ice_cream|cake|pastry|waffle|donut|pancake|shaved_ice|crepe|chocolate|gelato|frozen_yogurt', /甜點|冰|豆花|蛋糕|鬆餅|甜湯|芋圓|剉冰|dessert|紅豆|甜不辣湯/i],
  ]],
];
export const CUISINES = Object.fromEntries(GROUPS.flatMap(([, l]) => l.map(([k, label]) => [k, label])));
const RULES = GROUPS.flatMap(([, l]) => l.map(([k, , tags, name]) => ({ k, tags: new Set(tags.split('|')), name })));

// 有 cuisine 標籤就照標籤；沒有才看店名。回傳 { list, guessed }
export function classify(tags) {
  const own = (tags.cuisine || '').toLowerCase().split(/[;,]/).map(t => t.trim().replace(/\s+/g, '_')).filter(Boolean);
  const list = RULES.filter(r => own.some(t => r.tags.has(t))).map(r => r.k);
  if (tags['diet:vegetarian'] === 'only' || tags['diet:vegan'] === 'only') list.push('vegetarian');
  if (tags.amenity === 'cafe' && !own.length) list.push('coffee');
  if (tags.amenity === 'ice_cream') list.push('dessert');
  if (list.length) return { list: [...new Set(list)], guessed: false };
  const name = tags.name || '', hit = RULES.filter(r => r.name.test(name)).map(r => r.k);
  return { list: hit.slice(0, 3), guessed: hit.length > 0 };
}
