# features/shop

The Shop tab (owner request 4 Dec 2026): things a student buys for their profile with what they earned by practicing.

- `/[subject]/shop`: the balance top right (correct answers and minutes), then one card per item with the item shown
  on the student's own photo and name, its price, and Buy (asks once more), or Put on / Take off once bought.
- Money: correct answers (each question once, English and Math together) and minutes of practice (the same count as
  "time practicing"). Balance = earned minus spent. Buying never changes the leaderboard.
- First items and the owner's prices: name tag "Deep blue" 400 correct answers, profile background "Ember hall"
  500 correct answers, photo frame "Aurora ring" 1,800 minutes. Everything is free for the owner.
- What is worn shows on the dashboard profile, the public profile and the leaderboard (pieces in `core/shell/decor.tsx`,
  colors and motion in `app/globals.css` under "Shop"). The drawings are our own, in the spirit of the owner's samples.
- Data: `get_shop`, `shop_buy`, `shop_wear` (migration 0043). The database checks the balance and takes the price; the
  page only shows. Items and prices live in `private.shop_items`; a new item needs a row there and its drawing in `decor.tsx`.
- Preview with a made-up balance: `/dev/pages/shop`.
