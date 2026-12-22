# BorrowBox — Manual browser checks and screenshots

The API, database, restart and regression evidence is recorded automatically
(see [`../http/api-and-database.md`](../http/api-and-database.md) and
[`regression-runs.md`](../quality/regression-runs.md)). The checks below need a person
at a browser. The 14 screenshots were provided by Louai Shible on 22 December
2026 and are saved in [`screenshots/`](screenshots/). The record at the end
says what each picture shows, including where a picture shows less than the
step asks for.

الإثباتات بتاعة الـ API والداتابيز وإعادة التشغيل والتستات اتسجلت أوتوماتيك
في الملفين اللي فوق. الحاجات اللي تحت محتاجة حد يفتح المتصفح بنفسه. الـ 14 صورة
بعتها لؤي شبل يوم 22 ديسمبر 2026 وموجودة في `screenshots/`. السجل اللي في الآخر
بيقول كل صورة بتوري إيه، وفين الصورة بتوري أقل من المطلوب.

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
| A. Journey screenshots 1–10 | Screenshots provided by Louai Shible | 22 Dec 2026 | Chrome | All 10 files present. Items 3, 5, 7 and 9 show less than the step asks; see the notes below. |
| B. Responsive 1280 / 700 / 390 | Screenshots provided by Louai Shible | 22 Dec 2026 | Chrome | Present at 1280×900, 700×900 and 390×844. No sideways overflow is visible in any of them. |
| C. Keyboard steps 1–6 | Done by hand by Louai Shible; screenshot provided by him | 22 Dec 2026 | Chrome | Steps 1–4 and 6 passed, and step 5's Escape closed the form. Details, and the one point not reported, are below. |

### What each picture shows / كل صورة بتوري إيه

| File | Shows | Matches the step? |
|---|---|---|
| [`j1-filtered.png`](screenshots/j1-filtered.png) | Electronics and Available now ticked; two cards (HDMI Adapter Kit, USB-C Charger). | Yes |
| [`j1-empty.png`](screenshots/j1-empty.png) | Search `no-such-item-xyz`; the "No items found" message. | Yes |
| [`j1-network.png`](screenshots/j1-network.png) | A panel listing `GET /api/items?category=Electronics&available=true`, status 200, type fetch. | Partly. It is not the browser's DevTools Network tab and it does not show the JSON body. The request and its full JSON response are recorded in [`../http/api-and-database.md`](../http/api-and-database.md) (J1). |
| [`j2-form.png`](screenshots/j2-form.png) | Signed in as the student; the labelled borrow form filled in for HDMI Adapter Kit. | Yes |
| [`j2-invalid.png`](screenshots/j2-invalid.png) | Return date 12/22 before pickup 12/23; the browser's own date check stops the form ("Value must be 12/23/2026 or later"). | Partly. This is the browser-side check. The server's own rejection (400 VALIDATION_ERROR, no row created) is recorded in [`../http/api-and-database.md`](../http/api-and-database.md) (J2). |
| [`j2-confirmation.png`](screenshots/j2-confirmation.png) | Message "Request #1 for HDMI Adapter Kit is pending staff review." | Yes |
| [`j2-after-restart.png`](screenshots/j2-after-restart.png) | My requests showing request #1, Pending. | Partly. The picture cannot show that the server was restarted before it was taken. The stop, refused connection, restart and the request still being there are recorded in [`../http/api-and-database.md`](../http/api-and-database.md) (J2). |
| [`j3-pending-filter.png`](screenshots/j3-pending-filter.png) | Staff console, Borrowing requests filtered by Pending, request #1. | Yes |
| [`j3-approved.png`](screenshots/j3-approved.png) | After Approve: message "Request approved." and the Pending list now empty. | Partly. It shows the request left the Pending list, not the new status badge. The new status shows in `j3-student-view.png`, and the before/after rows are in [`../http/api-and-database.md`](../http/api-and-database.md) (J3). |
| [`j3-student-view.png`](screenshots/j3-student-view.png) | Student's My requests showing request #1, Approved. | Yes |
| [`layout-1280.png`](screenshots/layout-1280.png) | Desktop layout at 1280 px: header, hero, filters beside a three-column grid. | Yes |
| [`layout-700.png`](screenshots/layout-700.png) | 700 px: navigation moves under the logo, hero stacks, filters move above the grid. | Yes |
| [`layout-390.png`](screenshots/layout-390.png) | 390 px: the borrow form open and fitting the screen. | Partly. It shows the open form only, not the catalogue at 390 px. |
| [`keyboard-focus-trap.png`](screenshots/keyboard-focus-trap.png) | Open borrow form with the focus outline on Send borrowing request. | Yes, for step 3 only. |

الصور اللي مكتوب قدامها Partly ناقص فيها حاجة، والحاجة الناقصة متسجلة في
`../http/api-and-database.md`.

### Keyboard-only check by hand / فحص الكيبورد باليد

Done by Louai Shible in Chrome on 22 December 2026, using the keyboard only.
His results, step by step:

| Step | Result reported |
|---|---|
| 1. Tab order | Focus moves in a sensible order: navigation, filters, search, category, availability, then the item buttons. |
| 2. Open the form with Enter | Reached the **Request item** button with Tab and opened the form with Enter. |
| 3. Focus stays in the open form | Tab does not leave the form while it is open (also shown in `keyboard-focus-trap.png`). |
| 4. Fill and submit by keyboard | Dates and contact details filled in and sent without the mouse; the confirmation "Request #1 … is pending staff review" appeared. |
| 5. Escape | Escape closed the form. Whether focus went back to the button that opened it was not reported. |
| 6. Staff approval by keyboard | Reached the **Approve** button with Tab, pressed Enter, and the request became Approved. |

اتعمل باليد على Chrome يوم 22 ديسمبر 2026 بالكيبورد بس: الترتيب منطقي، Enter
بيفتح الفورم، Tab مش بيخرج برا الفورم وهي مفتوحة، الملء والإرسال اشتغلوا وظهر
التأكيد، Esc قفل الفورم، والموظف وصل لزرار Approve بالـ Tab وداس Enter والطلب بقى
Approved. رجوع التركيز للزرار بعد Esc ماتسجلش.
