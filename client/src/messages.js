// Arabic for messages that reach the page as English text: what the server answers and what the forms check.
const MESSAGES_AR = {
  // ZATCA clearance and reporting
  'Only an issued document has a PDF, a QR code and a share link.': 'المستند الصادر فقط له ملف PDF ورمز QR ورابط مشاركة.',
  'Waiting for ZATCA clearance. A standard invoice can be downloaded, printed, emailed or shared only after ZATCA has cleared it.': 'بانتظار تصريح الهيئة. لا يمكن تنزيل الفاتورة الضريبية أو طباعتها أو إرسالها أو مشاركتها إلا بعد أن تصرّح بها الهيئة.',
  'ZATCA rejected this document, so it can’t be downloaded, printed, emailed or shared. Issue a corrected invoice instead.': 'رفضت الهيئة هذا المستند، لذلك لا يمكن تنزيله أو طباعته أو إرساله أو مشاركته. أصدر فاتورة مصححة بدلًا منه.',
  'Only a document that ZATCA rejected can be corrected this way.': 'يمكن تصحيح المستند المرفوض من الهيئة فقط بهذه الطريقة.',
  'A correction must be the same kind of document as the rejected one.': 'يجب أن يكون التصحيح من نفس نوع المستند المرفوض.',
  'A corrected note must belong to the same invoice as the rejected one.': 'يجب أن يتبع الإشعار المصحح نفس الفاتورة التي يتبعها المستند المرفوض.',
  'Enter your industry, for example Retail or Restaurants.': 'أدخل نشاطك أو قطاعك، مثل Retail أو Restaurants.',
  'The industry must be 2 to 100 characters.': 'يجب أن يتكون النشاط من 2 إلى 100 حرف.',
  'Write the industry in English letters and numbers only.': 'اكتب النشاط بأحرف إنجليزية وأرقام فقط.',
  // note reasons, internal note, address rules
  'Choose the reason for this note.': 'اختر سبب هذا الإشعار.',
  'At most 300 characters.': '300 حرف كحد أقصى.',
  'At most 1000 characters.': '1000 حرف كحد أقصى.',
  'Building number must be exactly 4 digits.': 'يجب أن يتكون رقم المبنى من 4 أرقام بالضبط.',
  'Postal code must be exactly 5 digits.': 'يجب أن يتكون الرمز البريدي من 5 أرقام بالضبط.',
  'Additional number must be exactly 4 digits.': 'يجب أن يتكون الرقم الإضافي من 4 أرقام بالضبط.',
  'The company address breaks the Saudi address rules. Fix it in Company settings before issuing.': 'عنوان الشركة يخالف قواعد العنوان الوطني السعودي. صحّحه في إعدادات الشركة قبل الإصدار.',
  'The company address breaks the Saudi address rules. Fix it in Company settings before creating invoices.': 'عنوان الشركة يخالف قواعد العنوان الوطني السعودي. صحّحه في إعدادات الشركة قبل إنشاء الفواتير.',
  'This customer’s saved details break the rules for a standard tax invoice (see the flag on the Customers screen). Edit the customer first.': 'بيانات هذا العميل المحفوظة تخالف قواعد الفاتورة الضريبية القياسية (انظر العلامة في شاشة العملاء). عدّل العميل أولًا.',
  // server
  'A user with this email already has an account.': 'يوجد حساب بالفعل لمستخدم بهذا البريد الإلكتروني.',
  'A valid email and role are required.': 'يلزم إدخال بريد إلكتروني صحيح واختيار دور.',
  'A valid email is required.': 'يلزم إدخال بريد إلكتروني صحيح.',
  'An account with this email already exists.': 'يوجد حساب بهذا البريد الإلكتروني بالفعل.',
  'CR number is required.': 'رقم السجل التجاري مطلوب.',
  'Company not found.': 'لم يتم العثور على الشركة.',
  'Company profile is incomplete. VAT number, CR number, legal names and address are required before invoices can be created.':
    'ملف الشركة غير مكتمل. يلزم إدخال الرقم الضريبي ورقم السجل التجاري والاسم القانوني باللغتين والعنوان قبل إنشاء الفواتير.',
  'Complete the company details in Company settings first.': 'أكمل بيانات الشركة في إعدادات الشركة أولًا.',
  'This company is already connected to ZATCA.': 'هذه الشركة مرتبطة بهيئة الزكاة والضريبة والجمارك بالفعل.',
  'This step is already done. Continue with the next one.': 'هذه الخطوة منجزة بالفعل. تابع إلى الخطوة التالية.',
  'This step was already done.': 'هذه الخطوة منجزة بالفعل.',
  'Finish the previous step first.': 'أنجز الخطوة السابقة أولًا.',
  'The test documents must all pass first.': 'يجب أن تنجح جميع مستندات الاختبار أولًا.',
  'Enter the code from ZATCA’s portal.': 'أدخل الرمز من بوابة الهيئة.',
  'A code has only letters and numbers.': 'يتكون الرمز من أحرف وأرقام فقط.',
  'That code is not right. Check it on ZATCA’s portal and enter it again.': 'الرمز غير صحيح. تحقق منه في بوابة الهيئة وأدخله مرة أخرى.',
  'That code has expired (a code lasts 1 hour). Create a new one on ZATCA’s portal and enter it.': 'انتهت صلاحية الرمز (الرمز صالح لمدة ساعة). أنشئ رمزًا جديدًا في بوابة الهيئة وأدخله.',
  'ZATCA could not be reached. Wait a few minutes and try again.': 'تعذر الوصول إلى هيئة الزكاة والضريبة والجمارك. انتظر بضع دقائق ثم حاول مرة أخرى.',
  'The connection to ZATCA is not set up on this server yet. Nothing was sent.': 'الربط مع هيئة الزكاة والضريبة والجمارك غير مُعدّ على هذا الخادم بعد. لم يتم إرسال شيء.',
  'This company is set to Phase 2 but has no usable ZATCA certificate. Run the ZATCA setup again.': 'الشركة على المرحلة الثانية ولكن لا توجد شهادة صالحة. أعد إعداد الربط مع الهيئة.',
  'Email and password are required.': 'البريد الإلكتروني وكلمة المرور مطلوبان.',
  'Email, mobile number and password are required.': 'البريد الإلكتروني ورقم الجوال وكلمة المرور مطلوبة.',
  'Email, token and new password are required.': 'الرابط غير مكتمل، أو كلمة المرور الجديدة غير مدخلة.',
  'Email, token and password are required.': 'الرابط غير مكتمل، أو كلمة المرور غير مدخلة.',
  Forbidden: 'ليست لديك صلاحية للقيام بذلك.',
  'If that email is registered, a password reset link has been sent.':
    'إذا كان هذا البريد الإلكتروني مسجلًا لدينا، فقد أرسلنا إليه رابطًا لإعادة تعيين كلمة المرور.',
  'Internal server error': 'حدث خطأ في الخادم.',
  'Invalid email or password.': 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
  'Invoice not found.': 'لم يتم العثور على الفاتورة.',
  'Legal name (Arabic) is required.': 'الاسم القانوني بالعربية مطلوب.',
  'Legal name (English) is required.': 'الاسم القانوني بالإنجليزية مطلوب.',
  'Not authenticated': 'يلزم تسجيل الدخول.',
  'Password has been reset. You can now sign in.': 'تمت إعادة تعيين كلمة المرور. يمكنك الآن تسجيل الدخول.',
  'Password must be at least 8 characters.': 'يجب ألا تقل كلمة المرور عن 8 أحرف.',
  'The owner cannot be removed.': 'لا يمكن إزالة المالك.',
  'There can only be one owner per company.': 'لا يمكن أن يكون للشركة أكثر من مالك واحد.',
  'This account is temporarily locked due to repeated failed login attempts. Try again later or reset your password.':
    'تم قفل هذا الحساب مؤقتًا بسبب تكرار محاولات تسجيل الدخول الفاشلة. حاول مرة أخرى لاحقًا أو أعد تعيين كلمة المرور.',
  'This invite link is invalid or has expired.': 'رابط الدعوة غير صالح أو انتهت صلاحيته.',
  'This reset link is invalid or has expired.': 'رابط إعادة التعيين غير صالح أو انتهت صلاحيته.',
  'Too many failed attempts. This account has been temporarily locked and the owner has been notified.':
    'محاولات فاشلة كثيرة. تم قفل هذا الحساب مؤقتًا وإبلاغ المالك.',
  'User not found.': 'لم يتم العثور على المستخدم.',
  'VAT number must be exactly 15 digits and both start and end with the digit 3.':
    'يجب أن يتكون الرقم الضريبي من 15 رقمًا، وأن يبدأ وينتهي بالرقم 3.',
  'You cannot remove yourself.': 'لا يمكنك إزالة نفسك.',

  // customers
  'Enter your email address.': 'أدخل بريدك الإلكتروني.',
  'Enter a valid email address.': 'أدخل بريدًا إلكترونيًا صحيحًا.',
  'Enter your mobile number.': 'أدخل رقم جوالك.',
  'Enter a valid mobile number.': 'أدخل رقم جوال صحيحًا.',
  'Password must be at most 72 characters.': 'يجب ألا تزيد كلمة المرور عن 72 حرفًا.',
  'Password must contain at least one letter and one number.': 'يجب أن تحتوي كلمة المرور على حرف ورقم على الأقل.',
  'Please correct the highlighted fields.': 'يرجى تصحيح الحقول المحددة.',
  'Customer not found.': 'لم يتم العثور على العميل.',
  'Choose business or individual.': 'اختر منشأة أو فردًا.',
  'Enter a name in English or Arabic.': 'أدخل اسمًا بالإنجليزية أو بالعربية.',
  'This is too long.': 'هذا النص أطول من المسموح.',
  'VAT number must be exactly 15 digits, starting and ending with 3.': 'يجب أن يتكون الرقم الضريبي من 15 رقمًا بالضبط، وأن يبدأ وينتهي بالرقم 3.',
  'A business customer needs a VAT number.': 'العميل من المنشآت يحتاج إلى رقم ضريبي.',
  'Choose a valid ID type.': 'اختر نوع هوية صحيحًا.',
  'Enter the building number.': 'أدخل رقم المبنى.',
  'Enter the street.': 'أدخل اسم الشارع.',
  'Enter the district.': 'أدخل اسم الحي.',
  'Enter the city.': 'أدخل اسم المدينة.',
  'Enter the postal code.': 'أدخل الرمز البريدي.',
  'Enter the additional number.': 'أدخل الرقم الإضافي.',
  'Building number must be 4 digits.': 'يجب أن يتكون رقم المبنى من 4 أرقام.',
  'Postal code must be 5 digits.': 'يجب أن يتكون الرمز البريدي من 5 أرقام.',
  'Additional number must be 4 digits.': 'يجب أن يتكون الرقم الإضافي من 4 أرقام.',
  'Enter a valid email address.': 'أدخل بريدًا إلكترونيًا صحيحًا.',
  'This customer is already used on an invoice, so it can only be deactivated.': 'هذا العميل مستخدم في فاتورة بالفعل، لذلك يمكن إيقافه فقط ولا يمكن حذفه.',

  // items
  'Item not found.': 'لم يتم العثور على الصنف.',
  'Choose services or goods.': 'اختر خدمات أو سلعًا.',
  'Enter an item code.': 'أدخل رمز الصنف.',
  'This item code is already used in your company.': 'رمز الصنف هذا مستخدم بالفعل في شركتك.',
  'Enter a unit price of 0 or more.': 'أدخل سعر وحدة يساوي 0 أو أكثر.',
  'Choose a VAT category.': 'اختر فئة الضريبة.',
  'Choose the exemption reason.': 'اختر سبب الإعفاء.',
  'Choose a reason from the list for this VAT category.': 'اختر سببًا من القائمة الخاصة بفئة الضريبة هذه.',
  'This item is already used on an invoice, so it can only be deactivated.': 'هذا الصنف مستخدم في فاتورة بالفعل، لذلك يمكن إيقافه فقط ولا يمكن حذفه.',
  'Could not choose a free item code. Please try again.': 'تعذر اختيار رمز صنف متاح. يرجى المحاولة مرة أخرى.',

  // invoices, notes, sharing, reports, logo
  'Choose standard or simplified.': 'اختر فاتورة قياسية أو مبسطة.',
  'Choose a customer from the list.': 'اختر عميلًا من القائمة.',
  'Choose a customer, or enter the buyer’s details.': 'اختر عميلًا، أو أدخل بيانات المشتري.',
  'That customer was not found.': 'لم يتم العثور على هذا العميل.',
  'That customer is deactivated and can’t be used on a new invoice.': 'هذا العميل غير نشط ولا يمكن استخدامه في فاتورة جديدة.',
  'This customer’s record is incomplete for a standard tax invoice. Edit the customer first, or enter the buyer by hand.':
    'بيانات هذا العميل غير مكتملة للفاتورة الضريبية القياسية. عدّل بيانات العميل أولًا، أو أدخل بيانات المشتري يدويًا.',
  'Enter the buyer’s name.': 'أدخل اسم المشتري.',
  'A standard tax invoice needs the buyer’s VAT number.': 'تحتاج الفاتورة الضريبية القياسية إلى الرقم الضريبي للمشتري.',
  'Add at least one line.': 'أضف سطرًا واحدًا على الأقل.',
  'That item was not found.': 'لم يتم العثور على هذا الصنف.',
  'That item is deactivated and can’t be used on a new invoice.': 'هذا الصنف غير نشط ولا يمكن استخدامه في فاتورة جديدة.',
  'Enter the item name.': 'أدخل اسم الصنف.',
  'Quantity must be more than 0.': 'يجب أن تكون الكمية أكبر من 0.',
  'Quantity can have at most 4 decimals.': 'يمكن أن تحتوي الكمية على 4 خانات عشرية كحد أقصى.',
  'Enter a price of 0 or more.': 'أدخل سعرًا يساوي 0 أو أكثر.',
  'Price can have at most 4 decimals.': 'يمكن أن يحتوي السعر على 4 خانات عشرية كحد أقصى.',
  'Discount must be 0 or more.': 'يجب أن يكون الخصم 0 أو أكثر.',
  'Discount can have at most 2 decimals.': 'يمكن أن يحتوي الخصم على خانتين عشريتين كحد أقصى.',
  'The discount can’t be more than the line amount.': 'لا يمكن أن يتجاوز الخصم مبلغ السطر.',
  'Choose a reason from ZATCA’s list for this category.': 'اختر سببًا من قائمة هيئة الزكاة لهذه الفئة.',
  'Choose credit note or debit note.': 'اختر إشعارًا دائنًا أو مدينًا.',
  'Enter the reason for this note.': 'أدخل سبب هذا الإشعار.',
  'A credit note must be for more than 0.': 'يجب أن يكون مبلغ الإشعار الدائن أكبر من 0.',
  'A credit or debit note can only be issued against an invoice that has been issued.': 'لا يمكن إصدار إشعار دائن أو مدين إلا على فاتورة صادرة.',
  'An issued invoice can’t be deleted.': 'لا يمكن حذف فاتورة صادرة.',
  'An issued invoice can’t be edited. To correct it, issue a credit or debit note.': 'لا يمكن تعديل فاتورة صادرة. لتصحيحها، أصدر إشعارًا دائنًا أو مدينًا.',
  'Only an issued document has a PDF, a QR code and a share link.': 'المستند الصادر فقط له ملف PDF ورمز QR ورابط مشاركة.',
  'The company’s legal name is too long to fit in the QR code. Shorten it in Company settings.': 'الاسم القانوني للشركة أطول من أن يتسع في رمز QR. اختصره في إعدادات الشركة.',
  'This invoice is already issued, or it no longer exists.': 'هذه الفاتورة صادرة بالفعل أو لم تعد موجودة.',
  'This invoice is already issued.': 'هذه الفاتورة صادرة بالفعل.',
  'This invoice was issued a moment ago, so it can’t be deleted.': 'صدرت هذه الفاتورة قبل لحظات، لذلك لا يمكن حذفها.',
  'This invoice was issued while you were editing it, so it can’t be changed.': 'صدرت هذه الفاتورة أثناء تعديلك لها، لذلك لا يمكن تغييرها.',
  'Company profile is incomplete. VAT number, CR number, legal names and address are required before invoices can be issued.':
    'ملف الشركة غير مكتمل. يلزم إدخال الرقم الضريبي ورقم السجل التجاري والاسمين القانونيين والعنوان قبل إصدار الفواتير.',
  'Your free trial has ended. You can still view and download your documents, but you can’t issue new ones.':
    'انتهت فترتك التجريبية المجانية. لا يزال بإمكانك عرض مستنداتك وتنزيلها، لكن لا يمكنك إصدار مستندات جديدة.',
  'The end date can’t be before the start date.': 'لا يمكن أن يكون تاريخ النهاية قبل تاريخ البداية.',
  'Choose a PNG or JPG image.': 'اختر صورة بصيغة PNG أو JPG.',
  'The logo must be a PNG or JPG image.': 'يجب أن يكون الشعار صورة بصيغة PNG أو JPG.',
  'The logo must be smaller than 2 MB.': 'يجب أن يكون حجم الشعار أقل من 2 ميجابايت.',
  'That file is too large.': 'هذا الملف أكبر من المسموح.',
  'No logo.': 'لا يوجد شعار.',
  'Documents can’t be voided or cancelled. To correct an issued invoice, issue a credit or debit note.': 'لا يمكن إلغاء المستندات أو إبطالها. لتصحيح فاتورة صادرة، أصدر إشعارًا دائنًا أو مدينًا.',
  'Not found.': 'غير موجود.',
  'The request could not be read.': 'تعذرت قراءة الطلب.',

  // the server can't be reached
  'Request failed': 'تعذر تنفيذ الطلب.',
  'Failed to fetch': 'تعذر الاتصال بالخادم.',
  'Load failed': 'تعذر الاتصال بالخادم.', // Safari
  'NetworkError when attempting to fetch resource.': 'تعذر الاتصال بالخادم.', // Firefox

  // New invoice form
  'Choose the invoice date.': 'اختر تاريخ الفاتورة.',
  'Choose a customer.': 'اختر عميلًا.',
  'Choose an item on every line.': 'اختر صنفًا في كل سطر.',
  'Quantity must be more than 0 on every line.': 'يجب أن تكون الكمية أكبر من 0 في كل سطر.',
  'Price and discount cannot be negative.': 'لا يمكن أن يكون السعر أو الخصم بالسالب.',
  'A discount cannot be more than its line amount.': 'لا يمكن أن يتجاوز الخصم مبلغ السطر.',
};

// messages with a number or a name inside them
const PATTERNS = [
  [/^At most (\d+) characters\.$/, (n) => `${n} حرفًا كحد أقصى.`],
  [/^An invoice can have at most (\d+) lines\.$/, (n) => `يمكن أن تحتوي الفاتورة على ${n} سطرًا كحد أقصى.`],
  [
    /^This credit note \(([\d.]+) SAR\) is more than what is left to credit on (\S+): ([\d.]+) SAR\.$/,
    (amount, number, left) => `مبلغ هذا الإشعار الدائن (${amount} ريال) أكبر من المتبقي للإشعار على ${number}: ${left} ريال.`,
  ],
  [/^ZATCA did not accept the request\./, () => 'لم تقبل الهيئة الطلب.'],
  [/^The ZATCA environment "(\w+)" is not allowed/, (e) => `بيئة الهيئة "${e}" غير مسموحة في هذا الإصدار. يُسمح بالبيئة التجريبية (sandbox) فقط.`],
  [/^A test document failed: ([\s\S]*) Start again from Step 1 with a new code\.$/, (why) => `فشل أحد مستندات الاختبار: ${why} ابدأ من جديد من الخطوة 1 برمز جديد.`],
  [/^Address field/, () => 'أكمل جميع حقول العنوان.'],
];

export const messageAr = (text) => {
  if (MESSAGES_AR[text]) return MESSAGES_AR[text];
  for (const [pattern, make] of PATTERNS) {
    const m = pattern.exec(text);
    if (m) return make(...m.slice(1));
  }
  return undefined;
};
