// The nine solution pages: one record per page. src/layouts/Solution.astro renders the page head (title, lead,
// button, vendor logos, hero effect), the cubes strip and the form from it; the body comes from the page's own file.
// Vendor logos keep the prototype's computed sizes verbatim: `box` sizes the <li> by the figure's area, `img` places
// the image inside it (offsets trim the transparent margin of the file). Do not round or recompute these strings.

export interface Vendor { src: string; alt: string; box: string; img: string; cls?: string }
export interface Solution {
  slug: string;          // URL: /solutions/<slug>/
  title: string;         // H1, nav, footer
  lead: string;          // the line under the H1
  metaTitle: string;     // <title>
  description: string;   // meta description
  fx: string;            // hero effect id (window.ZbsFx)
  form: string;          // id prefix of the form fields
  vendors: Vendor[];     // empty = no logo strip
}

export const solutions: Solution[] = [
  {
    slug: "storage",
    title: "Системы хранения данных",
    lead: "Надёжное и безопасное управление информацией: подбираем, проектируем, внедряем и сопровождаем СХД.",
    metaTitle: "Системы хранения данных | Zerde Business Solutions",
    description: "Подбираем, проектируем, внедряем и сопровождаем системы хранения данных на оборудовании Huawei, Dell Technologies, HPE и NetApp.",
    fx: "surface",
    form: "s1storage",
    vendors: [
      { src: "/assets/logos/logo-huawei.svg", alt: "Huawei", box: "--w:106.17px;--h:17.14px", img: "--iw:106.39px;--ih:17.23px;--il:-0.17px;--it:-0.09px" },
      { src: "/assets/logos/logo-dell-technologies.svg", alt: "Dell Technologies", box: "--w:170.01px;--h:21.73px", img: "--iw:170.06px;--ih:21.73px;--il:-0.0px;--it:-0.0px" },
      { src: "/assets/logos/logo-hpe.svg", alt: "HPE", box: "--w:103.1px;--h:43.05px", img: "--iw:103.1px;--ih:43.05px;--il:-0.0px;--it:-0.0px" },
      { src: "/assets/logos/logo-netapp.svg", alt: "NetApp", box: "--w:106.75px;--h:19.23px", img: "--iw:106.8px;--ih:19.23px;--il:-0.0px;--it:-0.0px" },
    ],
  },
  {
    slug: "personal-data",
    title: "Защита персональных данных",
    lead: "Шифрование и контроль доступа к персональным данным по требованиям законодательства РК — на платформе Thales.",
    metaTitle: "Защита персональных данных на решениях Thales | Zerde Business Solutions",
    description: "Шифрование и контроль доступа к персональным данным по требованиям законодательства РК на платформе Thales.",
    fx: "facets",
    form: "s2personaldata",
    vendors: [
      { src: "/assets/logos/logo-thales.svg", alt: "Thales", box: "--w:138.95px;--h:16.48px", img: "--iw:138.95px;--ih:16.48px;--il:-0.0px;--it:-0.0px" },
    ],
  },
  {
    slug: "payment-security",
    title: "Защита платёжных систем",
    lead: "Платёжные HSM, управление ключами и защита платёжных данных для банков, процессинговых центров и FinTech — на решениях Thales.",
    metaTitle: "Защита платёжных систем на решениях Thales | Zerde Business Solutions",
    description: "Платёжные HSM payShield и Luna HSM, управление ключами CipherTrust и защита платёжных данных для банков, процессинговых центров и FinTech на решениях Thales.",
    fx: "ribbons",
    form: "s3paymentsecurity",
    vendors: [
      { src: "/assets/logos/logo-thales.svg", alt: "Thales", box: "--w:138.95px;--h:16.48px", img: "--iw:138.95px;--ih:16.48px;--il:-0.0px;--it:-0.0px" },
    ],
  },
  {
    slug: "information-security",
    title: "Информационная безопасность",
    lead: "Комплексная защита бизнеса от современных киберугроз.",
    metaTitle: "Информационная безопасность | Zerde Business Solutions",
    description: "Защита данных, бесперебойная работа цифровых сервисов и выполнение требований регуляторов. Решения Fortinet, Palo Alto Networks, Thales, Imperva, Splunk и других производителей.",
    fx: "mesh",
    form: "s4information",
    vendors: [
      { src: "/assets/logos/logo-thales.svg", alt: "Thales", box: "--w:138.95px;--h:16.48px", img: "--iw:138.95px;--ih:16.48px;--il:-0.0px;--it:-0.0px" },
      { src: "/assets/logos/logo-aqua-security.webp", alt: "Aqua Security", box: "--w:104.11px;--h:19.85px", img: "--iw:104.45px;--ih:20.15px;--il:-0.15px;--it:-0.15px" },
      { src: "/assets/logos/logo-delinea.webp", alt: "Delinea", box: "--w:91.74px;--h:21.29px", img: "--iw:92.18px;--ih:21.73px;--il:-0.22px;--it:-0.22px" },
      { src: "/assets/logos/logo-fortinet.svg", alt: "Fortinet", box: "--w:126.58px;--h:14.54px", img: "--iw:127.42px;--ih:15.43px;--il:-0.42px;--it:-0.46px" },
      { src: "/assets/logos/logo-fudo-security.webp", alt: "Fudo Security", box: "--w:108.51px;--h:28.65px", img: "--iw:108.79px;--ih:28.93px;--il:-0.14px;--it:-0.14px" },
      { src: "/assets/logos/logo-ibm-qradar.webp", alt: "IBM QRadar", box: "--w:131.48px;--h:22.65px", img: "--iw:131.96px;--ih:23.11px;--il:-0.24px;--it:-0.23px" },
      { src: "/assets/logos/logo-imperva.png", alt: "Imperva", cls: "mono-ink", box: "--w:98.75px;--h:26.46px", img: "--iw:98.75px;--ih:26.46px;--il:-0.0px;--it:-0.0px" },
      { src: "/assets/logos/logo-jumpserver.webp", alt: "JumpServer", box: "--w:130.07px;--h:26.21px", img: "--iw:130.4px;--ih:26.48px;--il:-0.13px;--it:-0.13px" },
      { src: "/assets/logos/logo-palo-alto-networks.png", alt: "Palo Alto Networks", box: "--w:111.64px;--h:20.47px", img: "--iw:112.05px;--ih:20.47px;--il:-0.1px;--it:-0.0px" },
      { src: "/assets/logos/logo-sonatype.webp", alt: "Sonatype", box: "--w:131.04px;--h:22.77px", img: "--iw:131.28px;--ih:23.0px;--il:-0.12px;--it:-0.12px" },
      { src: "/assets/logos/logo-splunk.webp", alt: "Splunk", box: "--w:105.73px;--h:29.32px", img: "--iw:106.1px;--ih:29.62px;--il:-0.15px;--it:-0.15px" },
    ],
  },
  {
    slug: "servers",
    title: "Серверные решения",
    lead: "Для стабильной и масштабируемой IT-инфраструктуры.",
    metaTitle: "Серверные решения | Zerde Business Solutions",
    description: "Серверы корпоративного уровня Dell Technologies, H3C, HPE, Supermicro и xFusion для критически важных бизнес-процессов, резервное копирование на Veeam и Commvault.",
    fx: "racks",
    form: "s5servers",
    vendors: [
      { src: "/assets/logos/logo-dell-technologies.svg", alt: "Dell Technologies", box: "--w:170.01px;--h:21.73px", img: "--iw:170.06px;--ih:21.73px;--il:-0.0px;--it:-0.0px" },
      { src: "/assets/logos/logo-h3c.svg", alt: "H3C", box: "--w:85.39px;--h:21.47px", img: "--iw:85.39px;--ih:21.47px;--il:-0.0px;--it:-0.0px" },
      { src: "/assets/logos/logo-hpe.svg", alt: "HPE", box: "--w:103.1px;--h:43.05px", img: "--iw:103.1px;--ih:43.05px;--il:-0.0px;--it:-0.0px" },
      { src: "/assets/logos/logo-supermicro.webp", alt: "Supermicro", box: "--w:85.43px;--h:43.38px", img: "--iw:85.88px;--ih:43.82px;--il:-0.22px;--it:-0.22px" },
      { src: "/assets/logos/logo-xfusion.svg", alt: "xFusion", cls: "mono-ink", box: "--w:126.66px;--h:16.14px", img: "--iw:126.66px;--ih:16.14px;--il:-0.0px;--it:-0.0px" },
      { src: "/assets/logos/logo-veeam.png", alt: "Veeam", box: "--w:106.11px;--h:19.12px", img: "--iw:106.11px;--ih:19.12px;--il:-0.0px;--it:-0.0px" },
      { src: "/assets/logos/logo-commvault.png", alt: "Commvault", box: "--w:141.09px;--h:23.2px", img: "--iw:141.09px;--ih:23.2px;--il:-0.0px;--it:-0.0px" },
    ],
  },
  {
    slug: "telecom",
    title: "Телекоммуникационное оборудование",
    lead: "Мы предлагаем широкий ассортимент инновационного оборудования, которое отвечает самым высоким стандартам качества и безопасности, от ведущих мировых брендов.",
    metaTitle: "Телекоммуникационное оборудование | Zerde Business Solutions",
    description: "Конвергентные и масштабируемые сети на оборудовании Huawei, Cisco и Extreme Networks.",
    fx: "threads",
    form: "s6telecom",
    vendors: [
      { src: "/assets/logos/logo-huawei.svg", alt: "Huawei", box: "--w:106.17px;--h:17.14px", img: "--iw:106.39px;--ih:17.23px;--il:-0.17px;--it:-0.09px" },
      { src: "/assets/logos/logo-cisco.svg", alt: "Cisco", box: "--w:84.3px;--h:44.49px", img: "--iw:84.3px;--ih:44.49px;--il:-0.0px;--it:-0.0px" },
      { src: "/assets/logos/logo-extreme-networks.webp", alt: "Extreme Networks", box: "--w:127.43px;--h:31.58px", img: "--iw:127.83px;--ih:31.9px;--il:-0.15px;--it:-0.16px" },
    ],
  },
  {
    slug: "virtualization",
    title: "Виртуализация",
    lead: "Несколько систем на одном оборудовании — каждая со своими ресурсами из общего пула и под управлением одной консоли.",
    metaTitle: "Виртуализация | Zerde Business Solutions",
    description: "Несколько систем на одном оборудовании, виртуализация сетей и хранилищ на решениях Huawei, H3C, SUSE и VMware.",
    fx: "tunnel",
    form: "s7virtualization",
    vendors: [
      { src: "/assets/logos/logo-huawei.svg", alt: "Huawei", box: "--w:106.17px;--h:17.14px", img: "--iw:106.39px;--ih:17.23px;--il:-0.17px;--it:-0.09px" },
      { src: "/assets/logos/logo-h3c.svg", alt: "H3C", box: "--w:85.39px;--h:21.47px", img: "--iw:85.39px;--ih:21.47px;--il:-0.0px;--it:-0.0px" },
      { src: "/assets/logos/logo-suse.webp", alt: "SUSE", box: "--w:66.63px;--h:32.58px", img: "--iw:66.97px;--ih:32.91px;--il:-0.17px;--it:-0.16px" },
      { src: "/assets/logos/logo-vmware.webp", alt: "VMware", box: "--w:116.65px;--h:17.82px", img: "--iw:116.88px;--ih:18.0px;--il:-0.09px;--it:-0.09px" },
    ],
  },
  {
    slug: "datacenter",
    title: "Решения для ЦОДов",
    lead: "Проектирование, построение и сопровождение контейнерных и стационарных ЦОД — от аудита до выбора систем.",
    metaTitle: "Решения для ЦОДов | Zerde Business Solutions",
    description: "Проектируем, строим и сопровождаем контейнерные и стационарные ЦОД на оборудовании Kehua Tech и Schneider Electric.",
    fx: "flow",
    form: "s8datacenter",
    vendors: [
      { src: "/assets/logos/logo-kehua-tech.webp", alt: "Kehua Tech", box: "--w:107.29px;--h:35.88px", img: "--iw:107.65px;--ih:36.25px;--il:-0.18px;--it:-0.18px" },
      { src: "/assets/logos/logo-schneider-electric.webp", alt: "Schneider Electric", box: "--w:97.43px;--h:28.79px", img: "--iw:97.8px;--ih:29.08px;--il:-0.15px;--it:-0.15px" },
    ],
  },
  {
    slug: "support",
    title: "Техническая поддержка",
    lead: "Гарантийное обслуживание сетевого оборудования, консультации и помощь по серверам, рабочим станциям и периферии.",
    metaTitle: "Техническая поддержка | Zerde Business Solutions",
    description: "Гарантийное обслуживание сетевого оборудования, консультации и помощь по серверам, рабочим станциям и периферии.",
    fx: "field",
    form: "s9support",
    vendors: [],
  },
];

export const solutionPath = (slug: string): string => `/solutions/${slug}/`;
export const solution = (slug: string): Solution => {
  const s = solutions.find((x) => x.slug === slug);
  if (!s) throw new Error(`Unknown solution slug: ${slug}`);
  return s;
};
