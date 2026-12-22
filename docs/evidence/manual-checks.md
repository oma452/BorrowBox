# BorrowBox — Manual browser checks and screenshots

The API, database, restart and regression evidence is recorded automatically
(see [`api-and-database.md`](api-and-database.md) and
[`regression-runs.md`](regression-runs.md)). The checks below need a person
at a browser, so they are a checklist to complete, not a record yet. Fill in
the table at the end after doing them, and save each screenshot in
`docs/evidence/screenshots/` with the file name given.

الإثباتات بتاعة الـ API والداتابيز وإعادة التشغيل والتستات اتسجلت أوتوماتيك
في الملفين اللي فوق. الحاجات اللي تحت محتاجة حد يفتح المتصفح بنفسه، فدي قائمة
تعملوها مش سجل لسه. بعد ما تخلصوا املوا الجدول اللي في الآخر، وحطوا كل صورة في
`docs/evidence/screenshots/` بنفس اسم الملف المكتوب.

## Setup / التجهيز

1. `npm install`, `cp .env.example .env`, `npm start`, open http://localhost:3000.
2. Demo accounts are in the README (student and staff).
3. Use a fresh database (delete `data/borrowbox.sqlite` first) so the screens match the recorded run.

١. شغلوا الأوامر اللي فوق وافتحوا http://localhost:3000.
٢. الحسابات التجريبية موجودة في الـ README.
٣. امسحوا `data/borrowbox.sqlite` الأول عشان تبدأوا بداتابيز جديدة.

## A. Screenshots for the three journeys / صور الرحلات التلاتة

| # | File name | What to show | المطلوب في الصورة |
|---|---|---|---|
| 1 | `j1-filtered.png` | Catalogue with category **Electronics** and **Available only** ticked; the filtered cards | الكتالوج وعليه فلتر Electronics و Available only والكروت اللي طلعت |
| 2 | `j1-empty.png` | Search for `no-such-item-xyz`; the empty-state message | بحث عن كلمة مش موجودة ورسالة "مفيش نتايج" |
| 3 | `j1-network.png` | DevTools → Network: the `GET /api/items?category=...&available=true` request and its 200 JSON response | تاب Network في DevTools وفيه طلب الـ GET والرد 200 |
| 4 | `j2-form.png` | Signed in as student, the labelled borrow form filled in | الفورم مفتوحة وعليها البيانات وأسماء الحقول ظاهرة |
| 5 | `j2-invalid.png` | Return date before pickup: the error message, no request created | رسالة الخطأ لما تاريخ الرجوع قبل الاستلام |
| 6 | `j2-confirmation.png` | Valid request: the confirmation with the request ID | رسالة التأكيد ورقم الطلب |
| 7 | `j2-after-restart.png` | Stop the server (Ctrl+C), `npm start` again, sign in, **My requests** still shows the request | وقفوا السيرفر وشغلوه تاني، وصفحة My requests لسه فيها الطلب |
| 8 | `j3-pending-filter.png` | Staff console, Borrowing requests filtered by **Pending** | الـ Staff console ومتفلتر على Pending |
| 9 | `j3-approved.png` | After Approve: the updated status badge | الطلب بعد الموافقة والبادج اتغير |
| 10 | `j3-student-view.png` | Student's **My requests** showing the new status | الطالب شايف الحالة الجديدة عنده |

## B. Responsive layout / التصميم على الشاشات المختلفة

DevTools → device toolbar (Ctrl+Shift+M). Check at each width that nothing
overflows sideways, text is readable, and the navigation and filters still
work.

افتحوا وضع الموبايل في DevTools (Ctrl+Shift+M) واتأكدوا في كل عرض إن مفيش حاجة
خارجة برا الشاشة بالعرض، والكلام مقروء، والقايمة والفلاتر شغالين.

| # | File name | Width |
|---|---|---|
| 11 | `layout-1280.png` | 1280 px (desktop) |
| 12 | `layout-700.png` | 700 px (tablet) |
| 13 | `layout-390.png` | 390 px (phone), catalogue and the borrow form open |

## C. Keyboard only / الكيبورد بس من غير ماوس

Put the mouse aside and use only Tab, Shift+Tab, Enter, Space and Escape.

سيبوا الماوس واستخدموا Tab و Shift+Tab و Enter و Space و Escape بس.

1. Tab through the header, search box, filters and item cards: every control gets a visible focus outline, in a sensible order.
   امشوا بالـ Tab على الهيدر والبحث والفلاتر والكروت: كل حاجة يبان عليها إطار التركيز وبترتيب منطقي.
2. Open an item and the borrow form with Enter: focus moves into the form.
   افتحوا عنصر وفورم الاستعارة بـ Enter: التركيز يدخل جوه الفورم.
3. Keep pressing Tab and Shift+Tab: focus stays inside the open form and does not reach the page behind it.
   فضلوا تدوسوا Tab و Shift+Tab: التركيز يفضل جوه الفورم وما يخرجش للصفحة اللي ورا.
4. Fill and submit the form with the keyboard only.
   املوا الفورم وابعتوه بالكيبورد بس.
5. Press Escape: the form closes and focus returns to the button that opened it.
   دوسوا Escape: الفورم تتقفل والتركيز يرجع للزرار اللي فتحها.
6. As staff, approve a request using only the keyboard.
   كموظف، وافقوا على طلب بالكيبورد بس.

Screenshot: `keyboard-focus-trap.png` (focus outline on the last control in the open form after pressing Tab).
الصورة: `keyboard-focus-trap.png` وفيها إطار التركيز على آخر حاجة في الفورم بعد Tab.

## Record / السجل

| Check | Done by | Date | Browser | Result / notes |
|---|---|---|---|---|
| A. Journey screenshots 1–10 | | | | |
| B. Responsive 1280 / 700 / 390 | | | | |
| C. Keyboard steps 1–6 | | | | |
