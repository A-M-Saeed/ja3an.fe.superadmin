import type { Translation } from 'primeng/api'
import type { PrimeNG } from 'primeng/config'

export type PrimeLang = 'ar' | 'en'

/**
 * PrimeNG strings per language (FR-011, FR-064). Digits are never localised,
 * so no string here contains a digit of any script.
 */
export const PRIME_LOCALES: Record<PrimeLang, Translation> = {
  ar: {
    // Saturday first
    firstDayOfWeek: 6,
    dayNames: [
      'الأحد',
      'الإثنين',
      'الثلاثاء',
      'الأربعاء',
      'الخميس',
      'الجمعة',
      'السبت'
    ],
    dayNamesShort: ['أحد', 'إثن', 'ثلا', 'أرب', 'خمي', 'جمع', 'سبت'],
    dayNamesMin: ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'],
    monthNames: [
      'يناير',
      'فبراير',
      'مارس',
      'أبريل',
      'مايو',
      'يونيو',
      'يوليو',
      'أغسطس',
      'سبتمبر',
      'أكتوبر',
      'نوفمبر',
      'ديسمبر'
    ],
    monthNamesShort: [
      'يناير',
      'فبراير',
      'مارس',
      'أبريل',
      'مايو',
      'يونيو',
      'يوليو',
      'أغسطس',
      'سبتمبر',
      'أكتوبر',
      'نوفمبر',
      'ديسمبر'
    ],
    dateFormat: 'dd/mm/yy',
    today: 'اليوم',
    clear: 'مسح',
    weekHeader: 'أسبوع',
    // Datepicker control names (read by screen readers).
    chooseYear: 'اختيار السنة',
    chooseMonth: 'اختيار الشهر',
    chooseDate: 'اختيار التاريخ',
    prevDecade: 'العقد السابق',
    nextDecade: 'العقد التالي',
    prevYear: 'السنة السابقة',
    nextYear: 'السنة التالية',
    prevMonth: 'الشهر السابق',
    nextMonth: 'الشهر التالي',
    prevHour: 'الساعة السابقة',
    nextHour: 'الساعة التالية',
    prevMinute: 'الدقيقة السابقة',
    nextMinute: 'الدقيقة التالية',
    prevSecond: 'الثانية السابقة',
    nextSecond: 'الثانية التالية',
    aria: {
      trueLabel: 'صحيح',
      falseLabel: 'خطأ',
      nullLabel: 'غير محدد',
      selectAll: 'تحديد الكل',
      unselectAll: 'إلغاء تحديد الكل',
      close: 'إغلاق',
      previous: 'السابق',
      next: 'التالي',
      navigation: 'التنقل',
      pageLabel: 'الصفحة {page}',
      firstPageLabel: 'الصفحة الأولى',
      lastPageLabel: 'الصفحة الأخيرة',
      nextPageLabel: 'الصفحة التالية',
      prevPageLabel: 'الصفحة السابقة',
      previousPageLabel: 'الصفحة السابقة',
      rowsPerPageLabel: 'عدد الصفوف في الصفحة',
      jumpToPageDropdownLabel: 'الانتقال إلى صفحة',
      jumpToPageInputLabel: 'الانتقال إلى صفحة',
      listLabel: 'قائمة الخيارات',
      removeLabel: 'إزالة',
      selectRow: 'تحديد الصف',
      unselectRow: 'إلغاء تحديد الصف',
      showFilterMenu: 'إظهار قائمة التصفية',
      hideFilterMenu: 'إخفاء قائمة التصفية'
    }
  },
  en: {
    firstDayOfWeek: 0,
    dayNames: [
      'Sunday',
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday'
    ],
    dayNamesShort: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    dayNamesMin: ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'],
    monthNames: [
      'January',
      'February',
      'March',
      'April',
      'May',
      'June',
      'July',
      'August',
      'September',
      'October',
      'November',
      'December'
    ],
    monthNamesShort: [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec'
    ],
    dateFormat: 'dd/mm/yy',
    today: 'Today',
    clear: 'Clear',
    weekHeader: 'Wk',
    chooseYear: 'Choose year',
    chooseMonth: 'Choose month',
    chooseDate: 'Choose date',
    prevDecade: 'Previous decade',
    nextDecade: 'Next decade',
    prevYear: 'Previous year',
    nextYear: 'Next year',
    prevMonth: 'Previous month',
    nextMonth: 'Next month',
    prevHour: 'Previous hour',
    nextHour: 'Next hour',
    prevMinute: 'Previous minute',
    nextMinute: 'Next minute',
    prevSecond: 'Previous second',
    nextSecond: 'Next second',
    aria: {
      trueLabel: 'True',
      falseLabel: 'False',
      nullLabel: 'Not selected',
      selectAll: 'Select all',
      unselectAll: 'Unselect all',
      close: 'Close',
      previous: 'Previous',
      next: 'Next',
      navigation: 'Navigation',
      pageLabel: 'Page {page}',
      firstPageLabel: 'First page',
      lastPageLabel: 'Last page',
      nextPageLabel: 'Next page',
      prevPageLabel: 'Previous page',
      previousPageLabel: 'Previous page',
      rowsPerPageLabel: 'Rows per page',
      jumpToPageDropdownLabel: 'Jump to page',
      jumpToPageInputLabel: 'Jump to page',
      listLabel: 'Option list',
      removeLabel: 'Remove',
      selectRow: 'Select row',
      unselectRow: 'Unselect row',
      showFilterMenu: 'Show filter menu',
      hideFilterMenu: 'Hide filter menu'
    }
  }
}

/** Applies the PrimeNG locale of `lang` (falls back to Arabic, the default). */
export function applyPrimeLocale(primeng: PrimeNG, lang: string): void {
  primeng.setTranslation(lang === 'en' ? PRIME_LOCALES.en : PRIME_LOCALES.ar)
}
