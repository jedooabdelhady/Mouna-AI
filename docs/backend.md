# الباك إند — دور 2
المسؤول: جدو · آخر تحديث: 2026-11-30

## عملت إيه

باك إند كامل على **Supabase** بدل الداتا الثابتة اللي في الصفحات:

- **13 جدول** (`supabase/migrations/0001_tables.sql`): محلات، منتجات، أسعار كل محل، حسابات، بيوت وأعضاء، سلة مشتركة للبيت، طلبات، مخزن البيت (pantry)، أحداث الاستهلاك، ومعدلات الاستهلاك بتاعة دور 6.
- **الأمان** (`0002_rls.sql`): الـ RLS شغال على كل جدول. الـ `anon` مالوش أي صلاحية. المحل بيشوف حاجته بس، والزبون بيشوف بيته بس. ومحدش يقدر يغير الـ role بتاعه أو يكتب في `orders` مباشرة.
- **تريجر التسجيل** (`0003_auth_trigger.sql`): أي حد يعمل sign-up بيتعمله profile كـ `customer` على طول، حتى لو بعت role تاني في الـ metadata.
- **الفانكشنز** (`0004_functions.sql`): البيوت وكود الدعوة، مقارنة الأسعار بسعر الوحدة، السلة متقسمة حسب المحل مع اقتراح الدمج، الطلبات والمخزون وحالة الطلب، المخزن والاستهلاك، stub للـ engine، و `reset_demo`.
- **الصور والـ Realtime** (`0005_storage.sql`): bucket عام اسمه `product-images` والرفع للأدمن بس، والطلبات live للمحل.
- **الـ seed**: `scripts/build-seed.mjs` بيحول الـ CSV لـ `supabase/seed.sql`، ومعاه CSV عينة (`SAMPLE-not-real`) بتغطي كل السيناريوهات.
- **سكريبتات**: `create-accounts.mjs` بيعمل حسابات المحلات والأدمن، و `upload-images.mjs` بيرفع الصور، و `reset-demo.mjs` بيرجع الديمو زي الأول.
- **146 تست** pgTAP في `supabase/tests/`، وكلهم بيعدوا.
- **العقد** اللي باقي الأدوار بيشتغلوا عليه: `docs/data-contract.md` (بالإنجليزي).

## إزاي شغال

محتاج Docker Desktop شغال و Supabase CLI و Node 20 أو أحدث.

**أول مرة:**
```powershell
supabase start
```
```powershell
supabase status -o env
```
خد `API_URL` و `ANON_KEY` و `SERVICE_ROLE_KEY` وحطهم في `.env.local` (انسخ `.env.example`)، واكتب الباسوردات بتاعة الأدمن والمحلات. الملف ده متجاهل من git، وماينفعش يترفع.

**كل ما تعمل reset أو تغير migration:**
```powershell
supabase db reset
```
```powershell
node --env-file=.env.local scripts/create-accounts.mjs
```
(`db reset` بيمسح حسابات الـ auth، فلازم تشغل `create-accounts` بعده.)

**التستات:**
```powershell
supabase test db
```

**لو الـ CSV اتغير (دور 3):**
```powershell
node scripts/build-seed.mjs
```
وبعدين `supabase db reset`. لو في غلط في الـ CSV السكريبت بيقف ويقولك رقم السطر.

**رفع الصور** (من `assets/products/*.jpg`):
```powershell
node --env-file=.env.local scripts/upload-images.mjs
```

**ترجيع الديمو** (بيمسح الزبائن وطلباتهم ويرجع الأسعار):
```powershell
node --env-file=.env.local scripts/reset-demo.mjs
```

**الـ Studio المحلي:** http://127.0.0.1:54323

**الرفع على مشروع Supabase أونلاين:**
```powershell
supabase login
```
```powershell
supabase link --project-ref <project-ref>
```
```powershell
supabase db push --include-seed
```
بعدها حط الـ URL والـ keys بتوع المشروع الأونلاين في `.env.local` تاني (أو ملف env تاني) وشغل `create-accounts.mjs` عليه.
**لازم تقفل Confirm email:** Dashboard → Authentication → Sign In / Providers → Email → اقفل **Confirm email** واعمل Save. وفي Authentication → URL Configuration حط رابط الموقع في Site URL و Redirect URLs.

## المصادر

صفحات دوكيومنتيشن Supabase اللي الشغل ماشي عليها (آخر مراجعة 2026-11-30):
- Row Level Security: https://supabase.com/docs/guides/database/postgres/row-level-security
- Database functions و security definer: https://supabase.com/docs/guides/database/functions
- Testing بـ pgTAP: https://supabase.com/docs/guides/database/testing
- Managing user data (تريجر الـ profile): https://supabase.com/docs/guides/auth/managing-user-data
- Auth Admin API (createUser): https://supabase.com/docs/reference/javascript/auth-admin-createuser
- Storage access control: https://supabase.com/docs/guides/storage/security/access-control
- Realtime postgres_changes: https://supabase.com/docs/guides/realtime/postgres-changes
- API keys: https://supabase.com/docs/guides/api/api-keys
- CLI reference: https://supabase.com/docs/reference/cli

الكود ده اتكتب بمساعدة **Claude Code**، وأنا راجعته واتأكدت منه بالتستات.

## القرارات وليه

- **الأسعار والإجماليات من الداتابيز بس.** `place_orders` بتحسب كل حاجة من `store_products` و `stores`، والكلاينت مايقدرش يبعت سعر.
- **أي كتابة في أكتر من جدول بتتعمل جوه فانكشن `security definer`،** وكل فانكشن بتتأكد بنفسها مين اللي بينادي ودوره وبيته أو محله. الفانكشنز اللي بتقرا بس `security invoker`، فالـ RLS بتشتغل عليها.
- **الـ helpers في schema اسمها `private`**، ودي مش ظاهرة في الـ API، عشان مايحصلش RLS recursive على `profiles` و `household_members`.
- **الستوك بيتقفل `for update`** بترتيب الـ id عشان مايحصلش deadlock، وبيتشيك ويتنقص في نفس الفانكشن.
- **التستات ليها fixtures خاصة بيها** (محلات t_a و t_b و t_c)، فلما دور 3 يغير الـ CSV التستات مش هتبوظ.
- **حساب الأدمن مايقدرش يغير حجم العبوة من الـ API،** لأن صلاحية الأعمدة على role الـ `authenticated` كله. حجم العبوة بيتغير من الـ CSV.
- **أي حاجة اتغيرت عن الخطة** مكتوبة بالسبب في `docs/data-contract.md` تحت "Changes from the plan" (28 نقطة).

## المشاكل واللي لسه فاضل

- **الـ CSV دي عينة.** دور 3 لازم يحط الداتا الحقيقية بنفس الأعمدة بالظبط، ويشغل `build-seed.mjs`.
- **`engine_predict` لسه stub** بيرجع `not_enough_data`. دور 6 هيبدله في `0006_engine.sql` بنفس الـ signature، والشروط في القسم 6 من العقد.
- **مفيش صور لسه** (`assets/products/` مش موجود)، فالـ `image_path` بـ `null` والواجهة لازم تحط placeholder.
- **مواعيد فتح المحل** متسجلة بس مش بتمنع الطلب.
- **على Supabase الأونلاين** لو `reset_demo` رجّع `auth_users_deleted: false` شغل `scripts/reset-demo.mjs`. المحلي اتجرب وشغال.
- **الـ Realtime** اتظبط (الجدول في الـ publication والـ RLS عليه)، بس ماجربتهوش من براوزر حقيقي. ده هيبان لما دور 4 يوصل الداشبورد.
- **بعد الـ merge** أي تغيير في الداتابيز لازم يبقى migration جديدة، مش تعديل في 0001 لـ 0005.
