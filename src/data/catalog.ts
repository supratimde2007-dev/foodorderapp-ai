import type { MenuItem } from '../types';

export const IMG_THALI =
  '/src/assets/images/dish_royal_thali_1797703512656.jpg';

export const IMG_TACOS =
  '/src/assets/images/dish_street_tacos_1797703513477.jpg';

export const IMG_GRAIN_BOWL =
  '/src/assets/images/dish_harvest_bowl_1797703513676.jpg';

export const IMG_LATTE_CROISSANT =
  '/src/assets/images/dish_chai_cafe_1797703514956.jpg';

export const IMG_RAMEN =
  '/src/assets/images/hero_bowls_street_1797702836881.jpg';

export const INITIAL_CATALOG: MenuItem[] = [
  // Thalis (18)
  { id: 'maharaja-thali', category: 'thali', name: 'Campus Maharaja Thali', kitchen: 'Annapurna Mess', prep: '10m', price: 180, stock: 14, img: IMG_THALI, featured: true },
  { id: 'mini-veg-thali', category: 'thali', name: 'Mini Veg Thali', kitchen: 'Annapurna Mess', prep: '6m', price: 110, stock: 22, img: IMG_THALI },
  { id: 'punjabi-paneer-thali', category: 'thali', name: 'Punjabi Paneer Thali', kitchen: 'North Block Kitchen', prep: '12m', price: 190, stock: 9, img: IMG_THALI },
  { id: 'south-indian-thali', category: 'thali', name: 'South Indian Banana Leaf Thali', kitchen: 'Dakshin Canteen', prep: '9m', price: 160, stock: 11, img: IMG_THALI },
  { id: 'bengali-fish-thali', category: 'thali', name: 'Bengali Machher Jhol Thali', kitchen: 'East Wing Kitchen', prep: '14m', price: 210, stock: 6, img: IMG_THALI },
  { id: 'gujarati-thali', category: 'thali', name: 'Homestyle Gujarati Thali', kitchen: 'Union Kitchen', prep: '10m', price: 150, stock: 15, img: IMG_THALI },
  { id: 'rajasthani-dal-baati', category: 'thali', name: 'Rajasthani Dal Baati Thali', kitchen: 'Heritage Mess', prep: '15m', price: 220, stock: 0, img: IMG_THALI },
  { id: 'rajma-chawal-thali', category: 'thali', name: 'Rajma Chawal Combo Thali', kitchen: 'Hostel 4 Canteen', prep: '7m', price: 120, stock: 18, img: IMG_THALI },
  { id: 'chole-bhature-thali', category: 'thali', name: 'Chole Bhature Platter', kitchen: 'North Block Kitchen', prep: '8m', price: 130, stock: 12, img: IMG_TACOS },
  { id: 'egg-curry-thali', category: 'thali', name: 'Homestyle Egg Curry Thali', kitchen: 'Hostel 2 Mess', prep: '11m', price: 155, stock: 8, img: IMG_THALI },
  { id: 'butter-chicken-thali', category: 'thali', name: 'Butter Chicken & Naan Thali', kitchen: 'Faculty Lounge Kitchen', prep: '13m', price: 240, stock: 5, img: IMG_THALI },
  { id: 'masala-dosa-platter', category: 'thali', name: 'Mysore Masala Dosa Platter', kitchen: 'Dakshin Canteen', prep: '7m', price: 115, stock: 19, img: IMG_TACOS },
  { id: 'idli-vada-sambar', category: 'thali', name: 'Idli Vada Sambar Thali', kitchen: 'Dakshin Canteen', prep: '5m', price: 90, stock: 24, img: IMG_THALI },
  { id: 'hyderabadi-biryani-thali', category: 'thali', name: 'Hyderabadi Dum Biryani Thali', kitchen: 'Deccan Spice', prep: '12m', price: 230, stock: 7, img: IMG_THALI },
  { id: 'veg-pulao-raita-thali', category: 'thali', name: 'Kashmiri Pulao & Raita Thali', kitchen: 'Annapurna Mess', prep: '9m', price: 140, stock: 10, img: IMG_THALI },
  { id: 'kadhi-pakora-thali', category: 'thali', name: 'Punjabi Kadhi Pakora Thali', kitchen: 'Hostel 4 Canteen', prep: '8m', price: 125, stock: 0, img: IMG_THALI },
  { id: 'palak-paneer-thali', category: 'thali', name: 'Palak Paneer & Roti Thali', kitchen: 'Union Kitchen', prep: '10m', price: 175, stock: 13, img: IMG_THALI },
  { id: 'jain-special-thali', category: 'thali', name: 'Sattvic Jain Special Thali', kitchen: 'Annapurna Mess', prep: '10m', price: 165, stock: 9, img: IMG_THALI },

  // Food trucks (12)
  { id: 'tacos', category: 'truck', name: 'Al Pastor Tacos', kitchen: 'Quad Taco Truck', prep: '8m', price: 200, stock: 12, img: IMG_TACOS, featured: true },
  { id: 'paneer-tikka-wrap', category: 'truck', name: 'Paneer Tikka Kathi Roll', kitchen: 'Roll Express Truck', prep: '7m', price: 140, stock: 16, img: IMG_TACOS },
  { id: 'chicken-seekh-roll', category: 'truck', name: 'Double Egg Chicken Roll', kitchen: 'Roll Express Truck', prep: '9m', price: 165, stock: 11, img: IMG_TACOS },
  { id: 'peri-peri-fries', category: 'truck', name: 'Loaded Peri-Peri Fries', kitchen: 'Midnight Bites Van', prep: '6m', price: 110, stock: 20, img: IMG_TACOS },
  { id: 'crispy-falafel-pita', category: 'truck', name: 'Crispy Falafel Pita Pocket', kitchen: 'Quad Taco Truck', prep: '8m', price: 150, stock: 7, img: IMG_TACOS },
  { id: 'veg-momos-steamed', category: 'truck', name: 'Darjeeling Veg Momos (8 pcs)', kitchen: 'Himalayan Cart', prep: '6m', price: 95, stock: 25, img: IMG_RAMEN },
  { id: 'tandoori-momos', category: 'truck', name: 'Tandoori Masala Momos', kitchen: 'Himalayan Cart', prep: '10m', price: 135, stock: 0, img: IMG_RAMEN },
  { id: 'pav-bhaji-slider', category: 'truck', name: 'Mumbai Butter Pav Bhaji', kitchen: 'Chaupati Truck', prep: '7m', price: 120, stock: 14, img: IMG_TACOS },
  { id: 'vada-pav-duo', category: 'truck', name: 'Classic Vada Pav Duo', kitchen: 'Chaupati Truck', prep: '4m', price: 70, stock: 30, img: IMG_TACOS },
  { id: 'mexican-quesadilla', category: 'truck', name: 'Chipotle Bean Quesadilla', kitchen: 'Quad Taco Truck', prep: '9m', price: 175, stock: 8, img: IMG_TACOS },
  { id: 'bun-maska-omelette', category: 'truck', name: 'Masala Omelette Bun Maska', kitchen: 'Midnight Bites Van', prep: '5m', price: 85, stock: 15, img: IMG_LATTE_CROISSANT },
  { id: 'schezwan-noodle-box', category: 'truck', name: 'Street Wok Schezwan Box', kitchen: 'Wok On Wheels', prep: '8m', price: 145, stock: 10, img: IMG_RAMEN },

  // Grain bowls (12)
  { id: 'bowl', category: 'bowl', name: 'Harvest Grain Bowl', kitchen: 'Union Kitchen', prep: '10m', price: 240, stock: 7, img: IMG_GRAIN_BOWL, featured: true },
  { id: 'ramen', category: 'bowl', name: 'Miso Ramen Bowl', kitchen: 'East Wing Noodle Bar', prep: '12m', price: 260, stock: 4, img: IMG_RAMEN, featured: true },
  { id: 'tandoori-quinoa-bowl', category: 'bowl', name: 'Tandoori Paneer Quinoa Bowl', kitchen: 'Green Leaf Studio', prep: '9m', price: 225, stock: 12, img: IMG_GRAIN_BOWL },
  { id: 'rajma-brown-rice-bowl', category: 'bowl', name: 'Rajma & Brown Rice Power Bowl', kitchen: 'Union Kitchen', prep: '8m', price: 160, stock: 17, img: IMG_GRAIN_BOWL },
  { id: 'teriyaki-tofu-bowl', category: 'bowl', name: 'Sesame Teriyaki Tofu Bowl', kitchen: 'East Wing Noodle Bar', prep: '10m', price: 215, stock: 9, img: IMG_RAMEN },
  { id: 'khichdi-ghee-bowl', category: 'bowl', name: 'Dal Khichdi & Desi Ghee Bowl', kitchen: 'Annapurna Mess', prep: '7m', price: 130, stock: 21, img: IMG_GRAIN_BOWL },
  { id: 'spicy-chicken-ramen', category: 'bowl', name: 'Spicy Chili Chicken Ramen', kitchen: 'East Wing Noodle Bar', prep: '12m', price: 275, stock: 6, img: IMG_RAMEN },
  { id: 'mediterranean-chickpea', category: 'bowl', name: 'Hummus & Roasted Chickpea Bowl', kitchen: 'Green Leaf Studio', prep: '8m', price: 195, stock: 0, img: IMG_GRAIN_BOWL },
  { id: 'curd-rice-tadka-bowl', category: 'bowl', name: 'Tempered Curd Rice Bowl', kitchen: 'Dakshin Canteen', prep: '5m', price: 105, stock: 18, img: IMG_GRAIN_BOWL },
  { id: 'thai-green-curry-bowl', category: 'bowl', name: 'Thai Green Curry & Jasmine Bowl', kitchen: 'East Wing Noodle Bar', prep: '11m', price: 250, stock: 8, img: IMG_RAMEN },
  { id: 'sprouts-millet-bowl', category: 'bowl', name: 'Foxtail Millet & Sprouts Bowl', kitchen: 'Green Leaf Studio', prep: '6m', price: 145, stock: 14, img: IMG_GRAIN_BOWL },
  { id: 'peri-peri-chicken-bowl', category: 'bowl', name: 'Grilled Peri-Peri Rice Bowl', kitchen: 'Union Kitchen', prep: '11m', price: 235, stock: 10, img: IMG_GRAIN_BOWL },

  // Coffee & Chai (12)
  { id: 'latte', category: 'coffee', name: 'Latte & Croissant', kitchen: 'Library Cafe', prep: '5m', price: 180, stock: 18, img: IMG_LATTE_CROISSANT, featured: true },
  { id: 'kulhad-masala-chai', category: 'coffee', name: 'Kulhad Adrak Masala Chai', kitchen: 'Tapri Corner', prep: '3m', price: 40, stock: 45, img: IMG_LATTE_CROISSANT },
  { id: 'madras-filter-coffee', category: 'coffee', name: 'Madras Brass Filter Coffee', kitchen: 'Dakshin Canteen', prep: '4m', price: 65, stock: 28, img: IMG_LATTE_CROISSANT },
  { id: 'iced-vietnamese-coffee', category: 'coffee', name: 'Iced Vietnamese Cold Brew', kitchen: 'Library Cafe', prep: '4m', price: 145, stock: 14, img: IMG_LATTE_CROISSANT },
  { id: 'hazelnut-cappuccino', category: 'coffee', name: 'Roasted Hazelnut Cappuccino', kitchen: 'Library Cafe', prep: '5m', price: 155, stock: 11, img: IMG_LATTE_CROISSANT },
  { id: 'mango-lassi', category: 'coffee', name: 'Alphonso Mango Lassi', kitchen: 'North Block Kitchen', prep: '4m', price: 95, stock: 16, img: IMG_LATTE_CROISSANT },
  { id: 'kesar-badam-milk', category: 'coffee', name: 'Warm Kesar Badam Milk', kitchen: 'Tapri Corner', prep: '4m', price: 80, stock: 12, img: IMG_LATTE_CROISSANT },
  { id: 'cold-coffee-icecream', category: 'coffee', name: 'Campus Thick Cold Coffee', kitchen: 'Midnight Bites Van', prep: '5m', price: 120, stock: 20, img: IMG_LATTE_CROISSANT },
  { id: 'matcha-oat-latte', category: 'coffee', name: 'Iced Matcha Oat Latte', kitchen: 'Library Cafe', prep: '5m', price: 190, stock: 0, img: IMG_LATTE_CROISSANT },
  { id: 'nimbu-mint-shikanji', category: 'coffee', name: 'Masala Nimbu Shikanji', kitchen: 'Tapri Corner', prep: '3m', price: 55, stock: 32, img: IMG_LATTE_CROISSANT },
  { id: 'hot-chocolate-brownie', category: 'coffee', name: 'Belgian Hot Chocolate & Brownie', kitchen: 'Library Cafe', prep: '6m', price: 195, stock: 9, img: IMG_LATTE_CROISSANT },
  { id: 'butter-croissant-espresso', category: 'coffee', name: 'Double Espresso & Butter Croissant', kitchen: 'Library Cafe', prep: '4m', price: 170, stock: 13, img: IMG_LATTE_CROISSANT },
];
