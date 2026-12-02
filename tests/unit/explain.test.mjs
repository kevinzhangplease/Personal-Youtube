// Descriptions keep only what explains the video: no sponsors, subscribe asks, links, credits.
import { cleanDescription as c } from '../../js/explain.js';
let bad = 0; const eq = (got, want, m) => { if (got !== want) { bad++; console.log('FAIL ' + m + '\n   got:  ' + JSON.stringify(got) + '\n   want: ' + JSON.stringify(want)); } };

eq(c('Learn how volcanoes erupt. Subscribe for more videos!'), 'Learn how volcanoes erupt.', 'a subscribe sentence is dropped, the explanation kept');
eq(c('Please like, comment and subscribe!\nToday we build a bird feeder from a milk carton.'), 'Today we build a bird feeder from a milk carton.', 'a subscribe line at the top is dropped');
eq(c('We bake bread together.\n\nThis video is sponsored by FreshBox. Use code BREAD20 for 20% off!\nFollow us on Instagram: https://instagram.com/x'), 'We bake bread together.', 'sponsor, promo code and social links are dropped');
eq(c('Planets of the solar system, explained.\nAs an Amazon Associate I earn from qualifying purchases: https://amzn.to/abc'), 'Planets of the solar system, explained.', 'affiliate lines are dropped');
eq(c('A story about a brave little train.\nBuy the book: example.com/book\nMerch: shop.example.com'), 'A story about a brave little train.', 'shop and merch plugs are dropped');
eq(c('Why is the sky blue?\n0:00 Intro\n1:20 Light\n3:45 Colours'), 'Why is the sky blue?', 'chapter timestamps are dropped');
eq(c('Frogs and how they grow.\n#frogs #nature #kids'), 'Frogs and how they grow.', 'hashtag lines are dropped');
eq(c('Frogs and how they grow.\nMusic by Kevin MacLeod\nCreated by Acme Studio\nHosted by Sam'), 'Frogs and how they grow.', 'credits are dropped');
eq(c('Frogs and how they grow.\n----------\nJoin our Patreon to support the show!\nBusiness inquiries: hi@example.com'), 'Frogs and how they grow.', 'a plug block after a separator is dropped');
eq(c('Rainbows form when light bends.\nWelcome to the official YouTube channel for Sparkle Kids! We make fun videos.'), 'Rainbows form when light bends.', 'channel boilerplate stops the description');
eq(c('Learn about volcanoes'), 'Learn about volcanoes', 'a lone short description is kept');
eq(c('ABC Kids (Australia)\nDisney Junior\nSubscribe now!'), '', 'only labels and plugs: nothing left');
eq(c('Subscribe to our channel!'), '', 'a plug alone: nothing left');
eq(c('Squeaks learns about the moon. Teachers: see the NGSS standards below!\nNGSS:\nESS1.A: The universe and its stars'), 'Squeaks learns about the moon.', 'curriculum standards are dropped');
eq(c(null), '', 'null is fine');
eq(c('Mix the paint, then add water. Stir slowly until it is smooth.'), 'Mix the paint, then add water. Stir slowly until it is smooth.', 'plain explanations are untouched');
console.log(bad ? bad + ' FAILED' : 'all explain tests pass'); process.exit(bad ? 1 : 0);
