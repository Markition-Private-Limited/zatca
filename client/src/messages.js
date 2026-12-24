// Arabic for messages that reach the page as English text: what the server answers and what the forms check.
const MESSAGES_AR = {
  // server
  'A user with this email already has an account.': 'يوجد حساب بالفعل لمستخدم بهذا البريد الإلكتروني.',
  'A valid email and role are required.': 'يلزم إدخال بريد إلكتروني صحيح واختيار دور.',
  'A valid email is required.': 'يلزم إدخال بريد إلكتروني صحيح.',
  'An account with this email already exists.': 'يوجد حساب بهذا البريد الإلكتروني بالفعل.',
  'CR number is required.': 'رقم السجل التجاري مطلوب.',
  'Company not found.': 'لم يتم العثور على الشركة.',
  'Company profile is incomplete. VAT number, CR number, legal names and address are required before invoices can be created.':
    'ملف الشركة غير مكتمل. يلزم إدخال الرقم الضريبي ورقم السجل التجاري والاسم القانوني باللغتين والعنوان قبل إنشاء الفواتير.',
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

export const messageAr = (text) =>
  MESSAGES_AR[text] || (text.startsWith('Address field') ? 'أكمل جميع حقول العنوان.' : undefined);
