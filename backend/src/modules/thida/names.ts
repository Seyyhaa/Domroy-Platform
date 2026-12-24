/** Everyday names of the 12 Khans, by their spelling in the data. The website has the same names. */
export const khanNames: Record<string, { name: string; name_km: string }> = {
  "Chamkar Mon": { name: "Chamkar Mon", name_km: "ចំការមន" },
  "Chbar Ampov": { name: "Chbar Ampov", name_km: "ច្បារអំពៅ" },
  "Chraoy Chongvar": { name: "Chroy Changvar", name_km: "ជ្រោយចង្វារ" },
  Dangkao: { name: "Dangkao", name_km: "ដង្កោ" },
  "Doun Penh": { name: "Daun Penh", name_km: "ដូនពេញ" },
  "Mean Chey": { name: "Meanchey", name_km: "មានជ័យ" },
  "Praek Pnov": { name: "Prek Pnov", name_km: "ព្រែកព្នៅ" },
  "Prampir Meakkakra": { name: "7 Makara", name_km: "៧មករា" },
  "Pur SenChey": { name: "Por Sen Chey", name_km: "ពោធិ៍សែនជ័យ" },
  "Russey Keo": { name: "Russey Keo", name_km: "ឫស្សីកែវ" },
  Saensokh: { name: "Sen Sok", name_km: "សែនសុខ" },
  "Tuol Kouk": { name: "Toul Kork", name_km: "ទួលគោក" },
};

/** Everyday names of Sangkats, by the start of their name in the data. The first match counts. */
const sangkatNames: [starts: string, name: string][] = [
  ["Boeng Keng Kang Ti Muoy", "BKK1"],
  ["Boeng Keng Kang Ti Pir", "BKK2"],
  ["Boeng Keng Kang Ti Bei", "BKK3"],
  ["Tuol Tumpung", "Toul Tom Poung"],
  ["Tonle Basak", "Tonle Bassac"],
  ["Tuek Thla", "Teuk Thla"],
  ["Tuek L'ak", "Teuk Laak"],
  ["Boeng Kak", "Boeung Kak"],
  ["Stueng Mean chey", "Stung Meanchey"],
  ["Chak Angrae", "Chak Angre"],
  ["Ou Ruessei", "Orussey"],
  ["Chaom Chau", "Chom Chao"],
  ["Preaek Lieb", "Prek Leap"],
  ["Preaek Ta Sek", "Prek Tasek"],
  ["Kaoh Dach", "Koh Dach"],
  ["Nirouth", "Niroth"],
];
export const everydayName = (sangkat: string) =>
  sangkatNames.find(([starts]) => sangkat.startsWith(starts))?.[1];
