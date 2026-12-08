// City → per-app ID table for the deep-link MVP.
//
// Sources (checked 7 Dec 2026):
// - redbus.id / redbus.name: sourceId / sourceName on redbus.in/bus-tickets/{from}-to-{to} pages.
// - abhibus.id / abhibus.name: assets/routes.json bundled in the AbhiBus Android app (see tools/abhibus_city_ids.py).
//   Where a city has two IDs, the one with live services was kept (Vadodara = "Baroda" 672, not 5684).
// - intrcity.id: city_id on intrcity.com/booking/{city}-bus-tickets pages. null = no IntrCity service listed.
// - zingbus.name: city name as zingbus.com lists it. null = not found in their city list.
// - vrl.slug: city in VRL's own city list (vrlbus.in), used in its /vrl-bus-from-{a}-to-{b} route page.
//   vrl.id: CM_CityID from POST vrlbus.in/DataBinding.aspx/Get_CityPair (row with IsPickup 0), for live fares (8 Dec 2026).
//   null = VRL doesn't list the city. A listed pair VRL doesn't run shows "0 Buses Found" on its site.
//
// To add a city, add one row. Leave an app's field null if you don't have its ID:
// that app's button is then shown as "not available for this city".

export const CITIES = [
  { slug: 'hyderabad', name: 'Hyderabad', redbus: { id: 124, name: 'Hyderabad' }, abhibus: { id: 3, name: 'Hyderabad' }, intrcity: { id: 1003666 }, zingbus: { name: 'Hyderabad' }, vrl: { slug: 'hyderabad', id: 7298 } },
  { slug: 'bangalore', name: 'Bangalore', redbus: { id: 122, name: 'Bengaluru' }, abhibus: { id: 7, name: 'Bangalore' }, intrcity: { id: 1001968 }, zingbus: { name: 'Bangalore' }, vrl: { slug: 'bangalore', id: 2318 } },
  { slug: 'chennai', name: 'Chennai', redbus: { id: 123, name: 'Chennai' }, abhibus: { id: 6, name: 'Chennai' }, intrcity: { id: 1002078 }, zingbus: { name: 'Chennai' }, vrl: { slug: 'chennai', id: 1061 } },
  { slug: 'vijayawada', name: 'Vijayawada', redbus: { id: 134, name: 'Vijayawada' }, abhibus: { id: 5, name: 'Vijayawada' }, intrcity: { id: 1003263 }, zingbus: { name: 'Vijayawada' }, vrl: { slug: 'vijayawada', id: 238 } },
  { slug: 'visakhapatnam', name: 'Visakhapatnam', redbus: { id: 248, name: 'Visakhapatnam' }, abhibus: { id: 58, name: 'Visakhapatnam' }, intrcity: { id: 1003755 }, zingbus: { name: 'Visakhapatnam' }, vrl: { slug: 'vizag', id: 5271 } },
  { slug: 'pune', name: 'Pune', redbus: { id: 130, name: 'Pune' }, abhibus: { id: 51, name: 'Pune' }, intrcity: { id: 1003924 }, zingbus: { name: 'Pune' }, vrl: { slug: 'pune', id: 718 } },
  { slug: 'mumbai', name: 'Mumbai', redbus: { id: 462, name: 'Mumbai' }, abhibus: { id: 4, name: 'Mumbai' }, intrcity: { id: 1004087 }, zingbus: { name: 'Mumbai' }, vrl: { slug: 'mumbai', id: 703 } },
  { slug: 'nagpur', name: 'Nagpur', redbus: { id: 624, name: 'Nagpur' }, abhibus: { id: 152, name: 'Nagpur' }, intrcity: { id: 1004445 }, zingbus: { name: 'Nagpur' }, vrl: { slug: 'nagpur', id: 704 } },
  { slug: 'nashik', name: 'Nashik', redbus: { id: 444, name: 'Nashik' }, abhibus: { id: 243, name: 'Nashik' }, intrcity: { id: 1004238 }, zingbus: { name: 'Nashik' }, vrl: { slug: 'nashik', id: 2384 } },
  { slug: 'aurangabad', name: 'Aurangabad', redbus: { id: 309, name: 'Aurangabad' }, abhibus: { id: 101, name: 'Aurangabad' }, intrcity: { id: 1004221 }, zingbus: { name: 'Aurangabad' }, vrl: { slug: 'aurangabad', id: 654 } },
  { slug: 'goa', name: 'Goa', redbus: { id: 210, name: 'Goa' }, abhibus: { id: 102, name: 'Goa' }, intrcity: { id: 1002773 }, zingbus: { name: 'Goa' }, vrl: { slug: 'goa', id: 2319 } },
  { slug: 'indore', name: 'Indore', redbus: { id: 313, name: 'Indore' }, abhibus: { id: 100, name: 'Indore' }, intrcity: { id: 1004850 }, zingbus: { name: 'Indore' }, vrl: null },
  { slug: 'bhopal', name: 'Bhopal', redbus: { id: 979, name: 'Bhopal' }, abhibus: { id: 1434, name: 'Bhopal' }, intrcity: null, zingbus: { name: 'Bhopal' }, vrl: null },
  { slug: 'raipur', name: 'Raipur', redbus: { id: 70014, name: 'Raipur' }, abhibus: { id: 1962, name: 'Raipur' }, intrcity: { id: 1007895 }, zingbus: { name: 'Raipur' }, vrl: { slug: 'raipur', id: 1645 } },
  { slug: 'ahmedabad', name: 'Ahmedabad', redbus: { id: 551, name: 'Ahmedabad' }, abhibus: { id: 242, name: 'Ahmedabad' }, intrcity: { id: 1004928 }, zingbus: { name: 'Ahmedabad' }, vrl: { slug: 'ahmedabad', id: 1 } },
  { slug: 'surat', name: 'Surat', redbus: { id: 473, name: 'Surat' }, abhibus: { id: 671, name: 'Surat' }, intrcity: { id: 1004457 }, zingbus: { name: 'Surat' }, vrl: { slug: 'surat', id: 80 } },
  { slug: 'vadodara', name: 'Vadodara', redbus: { id: 1003, name: 'Vadodara' }, abhibus: { id: 672, name: 'Baroda' }, intrcity: null, zingbus: { name: 'Vadodara' }, vrl: { slug: 'vadodara', id: 2595 } },
  { slug: 'udaipur', name: 'Udaipur', redbus: { id: 470, name: 'Udaipur' }, abhibus: { id: 1135, name: 'Udaipur' }, intrcity: null, zingbus: { name: 'Udaipur' }, vrl: null },
  { slug: 'jaipur', name: 'Jaipur', redbus: { id: 807, name: 'Jaipur' }, abhibus: { id: 241, name: 'Jaipur' }, intrcity: { id: 1005710 }, zingbus: { name: 'Jaipur' }, vrl: null },
  { slug: 'delhi', name: 'Delhi', redbus: { id: 733, name: 'Delhi' }, abhibus: { id: 344, name: 'Delhi' }, intrcity: { id: 1005922 }, zingbus: { name: 'Delhi' }, vrl: null },
  { slug: 'agra', name: 'Agra', redbus: { id: 1290, name: 'Agra' }, abhibus: { id: 239, name: 'Agra' }, intrcity: { id: 1005770 }, zingbus: { name: 'Agra' }, vrl: null },
  { slug: 'lucknow', name: 'Lucknow', redbus: { id: 1439, name: 'Lucknow' }, abhibus: { id: 339, name: 'Lucknow' }, intrcity: { id: 1005692 }, zingbus: { name: 'Lucknow' }, vrl: null },
  { slug: 'chandigarh', name: 'Chandigarh', redbus: { id: 833, name: 'Chandigarh' }, abhibus: { id: 1461, name: 'Chandigarh' }, intrcity: { id: 1006128 }, zingbus: { name: 'Chandigarh' }, vrl: null },
  { slug: 'amritsar', name: 'Amritsar', redbus: { id: 759, name: 'Amritsar' }, abhibus: { id: 1365, name: 'Amritsar' }, intrcity: { id: 1006213 }, zingbus: { name: 'Amritsar' }, vrl: null },
  { slug: 'shimla', name: 'Shimla', redbus: { id: 1285, name: 'Shimla' }, abhibus: { id: 2025, name: 'Shimla' }, intrcity: { id: 1006169 }, zingbus: { name: 'Shimla' }, vrl: null },
  { slug: 'manali', name: 'Manali', redbus: { id: 757, name: 'Manali' }, abhibus: { id: 1777, name: 'Manali' }, intrcity: { id: 1006254 }, zingbus: { name: 'Manali' }, vrl: null },
  { slug: 'dehradun', name: 'Dehradun', redbus: { id: 777, name: 'Dehradun' }, abhibus: { id: 396, name: 'Dehradun' }, intrcity: { id: 1006090 }, zingbus: { name: 'Dehradun' }, vrl: null },
  { slug: 'haridwar', name: 'Haridwar', redbus: { id: 802, name: 'Haridwar' }, abhibus: { id: 397, name: 'Haridwar' }, intrcity: { id: 1006057 }, zingbus: { name: 'Haridwar' }, vrl: null },
  { slug: 'kolkata', name: 'Kolkata', redbus: { id: 74820, name: 'Kolkata' }, abhibus: { id: 163, name: 'Kolkata' }, intrcity: null, zingbus: { name: 'Kolkata' }, vrl: null },
  { slug: 'bhubaneswar', name: 'Bhubaneswar', redbus: { id: 74676, name: 'Bhubaneswar' }, abhibus: { id: 215, name: 'Bhubaneswar' }, intrcity: null, zingbus: { name: 'Bhubaneswar' }, vrl: null },
  { slug: 'mysore', name: 'Mysore', redbus: { id: 129, name: 'Mysuru' }, abhibus: { id: 926, name: 'Mysore' }, intrcity: null, zingbus: { name: 'Mysore' }, vrl: { slug: 'mysore', id: 811 } },
  { slug: 'mangalore', name: 'Mangalore', redbus: { id: 95222, name: 'Mangaluru' }, abhibus: { id: 884, name: 'Mangalore' }, intrcity: null, zingbus: null, vrl: { slug: 'mangalore', id: 806 } },
  { slug: 'hubli', name: 'Hubli', redbus: { id: 222, name: 'Hubballi' }, abhibus: { id: 898, name: 'Hubli' }, intrcity: { id: 1002810 }, zingbus: { name: 'Hubli' }, vrl: { slug: 'hubli', id: 788 } },
  { slug: 'coimbatore', name: 'Coimbatore', redbus: { id: 141, name: 'Coimbatore' }, abhibus: { id: 794, name: 'Coimbatore' }, intrcity: { id: 1001127 }, zingbus: { name: 'Coimbatore' }, vrl: null },
  { slug: 'madurai', name: 'Madurai', redbus: { id: 126, name: 'Madurai' }, abhibus: { id: 1016, name: 'Madurai' }, intrcity: { id: 1000669 }, zingbus: { name: 'Madurai' }, vrl: null },
  { slug: 'trichy', name: 'Trichy', redbus: { id: 71929, name: 'Tiruchirapalli' }, abhibus: { id: 795, name: 'Trichy' }, intrcity: { id: 1001053 }, zingbus: { name: 'Trichy' }, vrl: null },
  { slug: 'salem', name: 'Salem', redbus: { id: 602, name: 'Salem' }, abhibus: { id: 868, name: 'Salem' }, intrcity: { id: 1001424 }, zingbus: { name: 'Salem' }, vrl: null },
  { slug: 'ernakulam', name: 'Ernakulam (Kochi)', redbus: { id: 216, name: 'Ernakulam' }, abhibus: { id: 530, name: 'Ernakulam' }, intrcity: null, zingbus: { name: 'Ernakulam' }, vrl: null },
];

export function findCity(slug) {
  return CITIES.find((c) => c.slug === slug) ?? null;
}
