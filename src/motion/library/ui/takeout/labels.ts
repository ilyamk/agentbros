/**
 * Google Takeout's own page strings, copied from the live page in both languages on 2026-12-25 (takeout.google.com with
 * hl=ru and hl=en). The product list is a shortened run of the real rows in their real order: the first, the rows round
 * Mail and the last.
 */
export const TAKEOUT_LOCALES = ["en", "ru"] as const;
export type TakeoutLocale = (typeof TAKEOUT_LOCALES)[number];

export type ProductIcon =
  | "account"
  | "phone"
  | "groups"
  | "saved"
  | "shopping"
  | "mail"
  | "home"
  | "street"
  | "google"
  | "alerts"
  | "keep"
  | "maps"
  | "voice"
  | "youtube";

export type Product = {
  id: string;
  icon: ProductIcon;
  title: string;
  /** Description lines as the page wraps them. */
  lines: string[];
  /** "More info" follows the last line. */
  more?: boolean;
  formats: string;
  data?: string;
  /** The blue notice under the row. */
  note?: string[];
  /** Off in the page's own first state. */
  off?: boolean;
};

export type TakeoutLabels = {
  account: string;
  title: string;
  intro: string[];
  create: string;
  step1: string;
  selected: (n: number) => string;
  total: number;
  initial: number;
  products: string;
  deselect: string;
  selectAll: string;
  more: string;
  rows: Product[];
  next: string;
  step2: string;
  progress: string;
  footer: string[];
  destination: string;
  transfer: string;
  byLink: string;
  /** Lines of the destination note; [text, link] runs. */
  linkNote: { text: string; link?: boolean }[][];
  frequency: string;
  options: { title: string; count: string }[];
  typeAndSize: string;
  fileType: string;
  zip: string;
  zipNote: string;
  fileSize: string;
  sizes: string[];
  sizeNote: string;
  createExport: string;
};

const multi = { en: "Multiple formats", ru: "Несколько форматов" };

export const TAKEOUT_LABELS: Record<TakeoutLocale, TakeoutLabels> = {
  ru: {
    account: "Аккаунт",
    title: "Google Архиватор",
    intro: [
      "Ваш аккаунт – ваши данные.",
      "Экспорт данных из вашего аккаунта Google для создания",
      "резервной копии или их использования в стороннем",
      "сервисе.",
    ],
    create: "СОЗДАНИЕ ЭКСПОРТА",
    step1: "Выберите данные",
    selected: (n) => `Выбрано: ${n} из 61`,
    total: 61,
    initial: 60,
    products: "Продукты",
    deselect: "Отменить выбор",
    selectAll: "Выбрать все",
    more: "Подробнее",
    rows: [
      {
        id: "account",
        icon: "account",
        title: "Аккаунт Google",
        lines: ["Данные о регистрации и статистика аккаунта."],
        formats: "Формат HTML",
      },
      {
        id: "phone",
        icon: "phone",
        title: "Аудио с телефона",
        lines: ["Аудиозаписи с телефона и их расшифровки."],
        more: true,
        formats: "Формат ZIP",
      },
      {
        id: "saved",
        icon: "saved",
        title: "Подборки",
        lines: [
          "Подборки сохраненных ссылок (на места, изображения, веб-страницы",
          "и т. д.) из Google Поиска и с Карт",
        ],
        more: true,
        formats: multi.ru,
      },
      {
        id: "shopping",
        icon: "shopping",
        title: "Покупки и бронирования",
        lines: ["Информация о ваших покупках и бронированиях, сделанных при", "помощи Поиска, Карт и Ассистента."],
        more: true,
        formats: multi.ru,
      },
      {
        id: "mail",
        icon: "mail",
        title: "Почта",
        lines: [
          "Электронные письма и прикрепленные файлы из вашего аккаунта Gmail",
          "в формате MBOX. Пользовательские настройки из аккаунта Gmail в",
          "формате JSON.",
        ],
        more: true,
        formats: multi.ru,
        data: "Выбраны все данные Почты",
      },
      {
        id: "home",
        icon: "home",
        title: "Приложение Google Home",
        lines: ["Информация об устройствах, комнатах, домах и истории из приложения", "Google Home."],
        more: true,
        formats: multi.ru,
      },
      {
        id: "street",
        icon: "street",
        title: "Просмотр улиц",
        lines: ["Фото и видео, загруженные в просмотр улиц"],
        formats: multi.ru,
      },
      {
        id: "voice",
        icon: "voice",
        title: "Voice",
        lines: [
          "Сохраненный журнал звонков, голосовых и текстовых сообщений из",
          "Google Voice, а также актуальные связанные номера",
        ],
        more: true,
        formats: multi.ru,
      },
      {
        id: "youtube",
        icon: "youtube",
        title: "YouTube и YouTube Music",
        lines: [
          "История просмотра и поиска, а также видео, комментарии и другой",
          "контент, созданный вами на YouTube и в YouTube Music.",
        ],
        more: true,
        formats: multi.ru,
        data: "Выбраны все данные YouTube",
      },
    ],
    next: "Далее",
    step2: "Выберите тип файлов, периодичность и способ получения экспорта",
    progress: "Ход выполнения экспорта",
    footer: ["Конфиденциальность", "Условия", "Справка", "О себе"],
    destination: "Способ получения",
    transfer: "Как вы хотите получить файл:",
    byLink: "По ссылке",
    linkNote: [
      [{ text: "Когда файлы будут готовы, вы получите электронное письмо со ссылкой. По ней вы" }],
      [{ text: "сможете скачать файлы в течение недели. Подробнее… о том, " }, { text: "как находить и", link: true }],
      [{ text: "просматривать свои данные, а также делиться ими", link: true }, { text: "…" }],
    ],
    frequency: "Частота",
    options: [
      { title: "Однократный экспорт", count: "1 раз" },
      { title: "Экспорт каждый месяц в течение одного года", count: "12 раз" },
      { title: "Регулярный экспорт каждые 2 месяца в течение года", count: "6 раз" },
    ],
    typeAndSize: "Тип и размер файла",
    fileType: "Тип файла:",
    zip: "ZIP",
    zipNote: "ZIP-файлы можно открыть практически на любом компьютере.",
    fileSize: "Размер файла:",
    sizes: ["1 ГБ", "2 ГБ", "4 ГБ", "10 ГБ", "50 ГБ"],
    sizeNote: "Экспортированных файлов может быть несколько.",
    createExport: "Создать экспорт",
  },
  en: {
    account: "Account",
    title: "Google Takeout",
    intro: [
      "Your account, your data.",
      "Export a copy of content in your Google Account to back it up",
      "or use it with a service outside of Google.",
    ],
    create: "CREATE A NEW EXPORT",
    step1: "Select data to include",
    selected: (n) => `${n} of 60 selected`,
    total: 60,
    initial: 59,
    products: "Products",
    deselect: "Deselect all",
    selectAll: "Select all",
    more: "More info",
    rows: [
      {
        id: "log",
        icon: "google",
        title: "Access Log Activity",
        lines: ["Collection of account activity logs"],
        note: [
          "Due to the size of content found in the Access Log Activity product, exports",
          "may take longer to process.",
        ],
        formats: multi.en,
        off: true,
      },
      {
        id: "alerts",
        icon: "alerts",
        title: "Alerts",
        lines: ["User Google Alerts subscriptions"],
        formats: "JSON format",
      },
      {
        id: "home",
        icon: "home",
        title: "Home App",
        lines: ["Device, room, home and history information from the Home App."],
        more: true,
        formats: multi.en,
      },
      {
        id: "keep",
        icon: "keep",
        title: "Keep",
        lines: ["Notes and media attachments stored in Google Keep."],
        more: true,
        formats: multi.en,
      },
      {
        id: "mail",
        icon: "mail",
        title: "Mail",
        lines: [
          "Messages and attachments in your Gmail account in MBOX format. User",
          "settings from your Gmail account in JSON format.",
        ],
        more: true,
        formats: multi.en,
        data: "All Mail data included",
      },
      {
        id: "maps",
        icon: "maps",
        title: "Maps",
        lines: ["Your preferences and personal places in Maps"],
        formats: multi.en,
        data: "All Maps data included",
      },
      {
        id: "places",
        icon: "maps",
        title: "Maps (your places)",
        lines: ["Records of your starred places and place reviews."],
        more: true,
        formats: multi.en,
      },
      {
        id: "voice",
        icon: "voice",
        title: "Voice",
        lines: ["Your saved Google Voice call history, messages and voicemails as well as", "current linked numbers."],
        more: true,
        formats: multi.en,
      },
      {
        id: "youtube",
        icon: "youtube",
        title: "YouTube and YouTube Music",
        lines: [
          "Watch and search history, videos, comments and other content you've created",
          "on YouTube and YouTube Music",
        ],
        more: true,
        formats: multi.en,
        data: "All YouTube data included",
      },
    ],
    next: "Next step",
    step2: "Choose file type, frequency & destination",
    progress: "Export progress",
    footer: ["Privacy", "Terms", "Help", "About"],
    destination: "Destination",
    transfer: "Transfer to:",
    byLink: "Send download link via email",
    linkNote: [
      [{ text: "When your files are ready, you'll get an email with a download link. You'll have one week to" }],
      [
        { text: "download your files. " },
        { text: "Learn more", link: true },
        { text: " about how to locate, access, and share your data." },
      ],
    ],
    frequency: "Frequency",
    options: [
      { title: "Export once", count: "1 export" },
      { title: "Export every month for 1 year", count: "12 exports" },
      { title: "Export every 2 months for 1 year", count: "6 exports" },
    ],
    typeAndSize: "File type & size",
    fileType: "File type:",
    zip: ".zip",
    zipNote: "Zip files can be opened on almost any computer",
    fileSize: "File size:",
    sizes: ["1 GB", "2 GB", "4 GB", "10 GB", "50 GB"],
    sizeNote: "The output of your request might be delivered in multiple files",
    createExport: "Create export",
  },
};
