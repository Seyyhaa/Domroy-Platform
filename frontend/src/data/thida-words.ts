/** The words Thida listens for. Khmer has no spaces between words, so Khmer entries match anywhere in a question. */

/** Reads a question or a name the same way: lower case, no accents or marks, Khmer digits, no spaces inside Khmer. */
export const plain = (text: string) =>
  text.toLowerCase().normalize("NFKC").replace(/[\u200b-\u200d'’`´]/g, "")
    .replace(/[é]/g, "e").replace(/[^\p{L}\p{M}\p{N}$]+/gu, " ")
    .replace(/(?<=[\u1780-\u17ff]) ?(\d)/g, (_, d: string) => "០១២៣៤៥៦៧៨៩"[Number(d)])
    .replace(/(?<=[\u1780-\u17ff]) (?=[\u1780-\u17ff])/g, "").trim()

const isKhmer = (word: string) => /[\u1780-\u17ff]/.test(word)
/** `question` and `word` must both be plain. English words stand alone, with an optional s. */
export const has = (question: string, word: string) =>
  isKhmer(word) ? question.includes(word) : new RegExp(`(?<![a-z0-9])${word}(?:s|es)?(?![a-z0-9])`).test(question)
export const hasAny = (question: string, words: string[]) => words.some((w) => has(question, plain(w)))

export const words = {
  /* Things no open source in Domroy can answer. */
  unknown: ["busy", "busier", "busiest", "foot traffic", "footfall", "traffic", "peak hour", "rush hour", "rating", "review", "income", "salary", "salaries", "crime", "safe", "weather", "flood", "revenue", "មមាញឹក", "ចរាចរណ៍", "ចំណូល", "ប្រាក់ខែ", "អាកាសធាតុ", "ទឹកជំនន់", "ការវាយតម្លៃ", "សុវត្ថិភាព"],
  success: ["success", "succeed", "successful", "profit", "profitable", "guarantee", "ជោគជ័យ", "ចំណេញ", "ធានា"],
  listing: ["rent", "rental", "renting", "lease", "buy", "for sale", "listing", "property", "properties", "real estate", "marketplace", "ជួល", "សម្រាប់លក់", "ចង់ទិញ", "ទិញផ្ទះ", "ទិញដី", "អចលនទ្រព្យ", "ទីផ្សារអចលនទ្រព្យ"],
  sale: ["buy", "sale", "ទិញ", "លក់"],
  rent: ["rent", "rental", "renting", "lease", "ជួល"],
  method: ["data", "source", "method", "calculate", "calculated", "how does it work", "how do you know", "accurate", "trust", "score mean", "score work", "scores work", "limit", "ទិន្នន័យ", "ប្រភព", "គណនា", "ទុកចិត្ត", "ត្រឹមត្រូវ", "ពិន្ទុមានន័យ"],
  people: ["how many people", "population", "residents", "how many children", "left out", "far from", "ប្រជាជន", "មនុស្សប៉ុន្មាន", "ប៉ុន្មាននាក់", "អ្នករស់នៅ", "ខ្វះសេវា"],
  best: ["best", "top", "where", "which", "recommend", "suggest", "open", "highest", "ល្អបំផុត", "ល្អជាងគេ", "កន្លែងណា", "ទីណា", "នៅឯណា", "តំបន់ណា", "ណែនាំ", "បើក"],
  why: ["why", "reason", "explain", "ហេតុអ្វី", "មូលហេតុ", "ពន្យល់"],
  here: ["here", "this area", "this place", "this hexagon", "this spot", "ទីនេះ", "តំបន់នេះ", "កន្លែងនេះ"],
  there: ["there", "that area", "that place", "ទីនោះ", "តំបន់នោះ", "កន្លែងនោះ"],
  who: ["who are you", "your name", "real person", "are you real", "human", "robot", "are you ai", "are you an ai", "what are you", "what can you do", "how old", "អ្នកជានរណា", "ឈ្មោះអ្វី", "ឈ្មោះអី", "ជាអ្នកណា", "មនុស្សពិត", "ជួយអ្វីបាន", "អាយុ"],
  thanks: ["thank", "thank you", "thx", "អរគុណ"],
  bye: ["bye", "goodbye", "see you", "លាហើយ", "លាសិន", "ជំរាបលា", "ជម្រាបលា"],
  hello: ["hello", "hi", "hey", "good morning", "good afternoon", "good evening", "help", "thida", "សួស្តី", "សួស្ដី", "ជំរាបសួរ", "ជម្រាបសួរ", "ជួយ", "ធីតា"],
}

export const verticalWords = {
  clinic: ["clinic", "hospital", "health", "healthcare", "health care", "doctor", "medical", "គ្លីនិក", "គ្លីនិច", "មន្ទីរពេទ្យ", "ពេទ្យ", "សុខាភិបាល", "សុខភាព"],
  school: ["school", "kindergarten", "education", "student", "សាលា", "អប់រំ", "សិស្ស"],
}

/** Everyday names for the place types of the API. Their official names are matched as well. */
export const typeWords: Record<string, string[]> = {
  coffee_shop: ["coffee shop", "coffee", "cafe", "ហាងកាហ្វេ", "កាហ្វេ"],
  restaurant: ["restaurant", "ភោជនីយដ្ឋាន", "ហាងបាយ"],
  pharmacy: ["pharmacy", "pharmacies", "drugstore", "ឱសថស្ថាន", "ហាងថ្នាំ"],
  bakery: ["bakery", "bakeries", "ហាងនំ"],
  bar: ["bar", "pub", "nightclub"],
  convenience_store: ["convenience store", "minimart", "mini mart", "mart", "ម៉ាត"],
  supermarket: ["supermarket", "grocery", "ផ្សារទំនើប"],
  clothing_store: ["clothing", "clothes", "fashion", "សម្លៀកបំពាក់", "ហាងខោអាវ"],
  phone_shop: ["phone shop", "ហាងទូរស័ព្ទ"],
  hair_and_beauty_salon: ["salon", "hair salon", "beauty salon", "barber", "hairdresser", "កាត់សក់", "ហាងធ្វើសក់", "អ៊ុតសក់"],
  spa_and_massage: ["spa", "massage", "ស្ប៉ា", "ម៉ាស្សា"],
  gym: ["gym", "fitness", "ហាត់ប្រាណ"],
  laundry: ["laundry", "បោកអ៊ុត"],
  bank: ["bank", "microfinance", "ធនាគារ"],
  hotel: ["hotel", "guesthouse", "guest house", "សណ្ឋាគារ", "ផ្ទះសំណាក់"],
  car_wash: ["car wash", "លាងឡាន", "លាងរថយន្ត"],
  car_repair: ["car repair", "garage", "ជួសជុលឡាន", "ជួសជុលរថយន្ត"],
  motorcycle_shop: ["motorcycle", "motorbike", "moto", "ម៉ូតូ"],
  furniture_store: ["furniture", "គ្រឿងសង្ហារិម"],
  bookstore: ["bookstore", "book shop", "bookshop", "stationery", "បណ្ណាគារ"],
  dental_clinic: ["dental clinic", "dental", "dentist", "គ្លីនិកធ្មេញ", "ពេទ្យធ្មេញ"],
  language_and_training: ["language school", "training centre", "training center", "សាលាភាសា"],
  pet_shop: ["pet shop", "vet", "សត្វចិញ្ចឹម"],
}

/** The everyday names of the 12 Khans in our data. `khan` is the spelling in the data. */
export const khans: { khan: string; name: string; name_km: string; also: string[] }[] = [
  { khan: "Chamkar Mon", name: "Chamkar Mon", name_km: "ចំការមន", also: ["chamkarmon", "ចម្ការមន"] },
  { khan: "Chbar Ampov", name: "Chbar Ampov", name_km: "ច្បារអំពៅ", also: ["chhbar ampov", "chbar ampeou"] },
  { khan: "Chraoy Chongvar", name: "Chroy Changvar", name_km: "ជ្រោយចង្វារ", also: ["chroy chongvar", "chrouy changvar", "chroy changva"] },
  { khan: "Dangkao", name: "Dangkao", name_km: "ដង្កោ", also: ["dangkor", "dang kor"] },
  { khan: "Doun Penh", name: "Daun Penh", name_km: "ដូនពេញ", also: ["don penh"] },
  { khan: "Mean Chey", name: "Meanchey", name_km: "មានជ័យ", also: ["mean chey"] },
  { khan: "Praek Pnov", name: "Prek Pnov", name_km: "ព្រែកព្នៅ", also: ["prek phnov", "preaek phnov"] },
  { khan: "Prampir Meakkakra", name: "7 Makara", name_km: "៧មករា", also: ["prampi makara", "prampir makara", "ប្រាំពីរមករា"] },
  { khan: "Pur SenChey", name: "Por Sen Chey", name_km: "ពោធិ៍សែនជ័យ", also: ["por senchey", "pou senchey", "po senchey", "pur sen chey", "ពោធិសែនជ័យ"] },
  { khan: "Russey Keo", name: "Russey Keo", name_km: "ឫស្សីកែវ", also: ["russei keo", "ruessei kaev", "ឬស្សីកែវ"] },
  { khan: "Saensokh", name: "Sen Sok", name_km: "សែនសុខ", also: ["sensok", "saen sokh"] },
  { khan: "Tuol Kouk", name: "Toul Kork", name_km: "ទួលគោក", also: ["tuol kork", "toul kouk", "tuol kok", "toul kok"] },
]

/** Everyday names of one or more Sangkats. `starts` matches the start of the Sangkat names in the data. */
export const nicknames: { starts: string; name: string; name_km: string; also: string[] }[] = [
  { starts: "Boeng Keng Kang Ti Muoy", name: "BKK1", name_km: "បឹងកេងកងទី ១", also: ["bkk 1", "boeung keng kang 1", "បឹងកេងកង១"] },
  { starts: "Boeng Keng Kang Ti Pir", name: "BKK2", name_km: "បឹងកេងកងទី ២", also: ["bkk 2", "boeung keng kang 2", "បឹងកេងកង២"] },
  { starts: "Boeng Keng Kang Ti Bei", name: "BKK3", name_km: "បឹងកេងកងទី ៣", also: ["bkk 3", "boeung keng kang 3", "បឹងកេងកង៣"] },
  { starts: "Boeng Keng Kang", name: "BKK", name_km: "បឹងកេងកង", also: ["boeung keng kang", "boeng keng kang"] },
  { starts: "Tuol Tumpung", name: "Toul Tom Poung", name_km: "ទួលទំពូង", also: ["tuol tumpung", "tuol tompoung", "russian market", "ផ្សារទួលទំពូង"] },
  { starts: "Tonle Basak", name: "Tonle Bassac", name_km: "ទន្លេបាសាក់", also: [] },
  { starts: "Tuek Thla", name: "Teuk Thla", name_km: "ទឹកថ្លា", also: ["toek thla"] },
  { starts: "Tuek L'ak", name: "Teuk Laak", name_km: "ទឹកល្អក់", also: ["toek laak", "tuek lak"] },
  { starts: "Boeng Kak", name: "Boeung Kak", name_km: "បឹងកក់", also: ["boeng kak"] },
  { starts: "Stueng Mean chey", name: "Stung Meanchey", name_km: "ស្ទឹងមានជ័យ", also: ["steung meanchey", "stueng meanchey", "stung mean chey"] },
  { starts: "Chak Angrae", name: "Chak Angre", name_km: "ចាក់អង្រែ", also: [] },
  { starts: "Ou Ruessei", name: "Orussey", name_km: "អូរឫស្សី", also: ["ou ruessei", "o russey", "អូឫស្សី"] },
  { starts: "Chaom Chau", name: "Chom Chao", name_km: "ចោមចៅ", also: ["choam chao", "chaom chao"] },
  { starts: "Preaek Lieb", name: "Prek Leap", name_km: "ព្រែកលៀប", also: [] },
  { starts: "Preaek Ta Sek", name: "Prek Tasek", name_km: "ព្រែកតាសេក", also: ["prek ta sek"] },
  { starts: "Kaoh Dach", name: "Koh Dach", name_km: "កោះដាច់", also: ["silk island"] },
  { starts: "Nirouth", name: "Niroth", name_km: "និរោធ", also: [] },
]
