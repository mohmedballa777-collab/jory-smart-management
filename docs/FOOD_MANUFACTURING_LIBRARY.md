# مكتبة التصنيع الغذائي في جوري

## البنية
- فهرس الكتب والمراجع محفوظ في قاعدة المستقبل D1 داخل جدول `jory_library_books`.
- كل سجل مرتبط بمؤسسة عبر `organization_id`.
- أعضاء المؤسسة يمكنهم قراءة المراجع؛ الإضافة محصورة في `owner` و`admin`.
- Worker API يسمح بمورد `jory_library_books` بعد التحقق من جلسة Supabase وعضوية المؤسسة.
- يدعم التطبيق البحث بالعنوان/المؤلف/الوصف والتصفية حسب التصنيف.

## طريقة الوصول للكتب
المكتبة تحفظ بيانات الفهرسة وروابط المصادر الأصلية. زر «فتح المصدر / تنزيل الكتاب» يفتح صفحة الناشر أو ملف PDF مباشرة؛ لذلك قد تختلف طريقة التنزيل حسب الموقع الأصلي.

## المصادر الأولية المضافة
1. Food Engineering — IntechOpen (كتاب وفصول مفتوحة الوصول).
2. Home-based Fruit and Vegetable Processing — FAO (2008).
3. Technical Manual on Small-Scale Processing of Fruits and Vegetables — FAO.
4. Fruit and Vegetable Processing — FAO.
5. Unit Operations and Unit Processes for Beet and Cane Sugar Production — UNIDO (1974).

يجب احترام شروط الترخيص الموضحة لكل مصدر وعدم إعادة توزيع أي ملف إلا وفق ترخيصه.

## حدود التخزين
رفع ملفات PDF إلى مساحة تخزين تابعة لجوري غير متاح حالياً؛ خدمة Cloudflare R2 غير مفعّلة في الحساب. النسخة الحالية تفتح الملفات من مواقع الناشرين والمصادر الأصلية. عند تفعيل تخزين ملفات مناسب يمكن إضافة رفع داخلي دون تغيير نموذج فهرسة الكتب.

## النشر
- مخطط D1 موجود في `cloudflare/d1/migrations/0002_jory_library_books.sql`.
- مصدر Worker API محفوظ في `cloudflare/jory-data-api/worker.js`.
