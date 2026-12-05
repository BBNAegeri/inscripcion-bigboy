import { logoBase64 } from './publicidad-logo.mjs';

export const sender = 'bigboynautica@gmail.com';
export const professionalHeading = 'Haz del mar tu profesión';
const excursions = 'Con la habilitación aneja, puedes patronear chárteres de excursiones turísticas o pesca recreativa con hasta 6 pasajeros, a un máximo de 5 millas náuticas del punto de salida.';
export const courses = {
  PER: {
    name: 'Patrón de Embarcaciones de Recreo',
    intro: '¿Te gustaría seguir avanzando en tu formación náutica? Da el siguiente paso con el título de PER y disfruta de nuevas posibilidades de navegación.',
    benefits: 'Embarcaciones de hasta 15 metros, navegación hasta 12 millas de la costa y navegación entre islas de un mismo archipiélago.',
    professional: 'Con el PER y la habilitación aneja, puedes realizar traslados profesionales de embarcaciones de recreo hasta 5 millas náuticas de la costa.',
    hours: 'Lunes de 18:00 a 21:00',
    extra: 'En caso de completar el primer grupo, abriremos un segundo grupo los miércoles de 18:00 a 21:00.',
  },
  PY: {
    name: 'Patrón de Yate',
    intro: 'Ahora que tienes tu PER, te animamos a dar el siguiente paso en tu formación y ampliar tus horizontes como navegante.',
    benefits: 'Embarcaciones de hasta 24 metros y navegación hasta 150 millas de la costa.',
    professional: excursions,
    hours: 'Martes y jueves de 16:30 a 18:30',
    extra: '',
  },
  CY: {
    name: 'Capitán de Yate',
    intro: 'Completa tu formación náutica con la máxima titulación de recreo y prepárate para navegar por cualquier lugar del mundo.',
    benefits: 'Embarcaciones de recreo de hasta 24 metros sin limitaciones geográficas.',
    professional: excursions + ' Si además obtienes el certificado PPER, podrás patronear chárteres con hasta 12 pasajeros, según el aforo autorizado de la embarcación.',
    hours: 'Martes y jueves de 19:00 a 21:00',
    extra: '',
  },
};
export const designCss = `*{box-sizing:border-box}body{margin:0;background:#eef2f5;color:#243444;font:16px/1.6 Arial,sans-serif}main{max-width:760px;margin:24px auto;padding:16px}.editor,article{background:white;border:1px solid #dce2e7;border-radius:12px;overflow:hidden}.editor{padding:22px;margin-bottom:24px}h2{margin:0 0 16px}label{display:block;font-size:13px;font-weight:bold;margin-top:12px}input,select{width:100%;padding:11px;border:1px solid #cbd5df;border-radius:6px;font:inherit}.grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}header{background:#000;text-align:center;padding:8px 0;color:white;font-size:12px}header img{display:block;width:85%;max-width:540px;margin:auto}.body{padding:28px}h1{text-align:center;font-size:27px;line-height:1.2;margin:0 0 12px}.course{text-align:center;color:#149fc9;font-size:23px;font-weight:bold;line-height:1.3}.sub{text-align:center;color:#64748b}.schedule{background:#f1f5f9;padding:18px;border-radius:8px;margin:22px 0}.schedule p{margin:8px 0}.schedule small{display:block;color:#64748b}.center{text-align:center}footer{border-top:1px solid #ddd;padding-top:14px;font-size:12px;color:#64748b}.note{font-size:12px;color:#64748b}@media(max-width:480px){main{margin:0;padding:10px}.body{padding:20px}.grid{gap:8px}}`;

const escape = (value) => String(value).replace(/[&<>"']/g, (char) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
export const formatDate = (value) => value
  ? new Intl.DateTimeFormat('es-ES', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(value))
  : 'Pendiente de confirmar';

// Keep the background and text on the same link, even when Gmail filters the stylesheet.
function emailButton(href, content, background) {
  return `<a href="${href}" style="display:inline-block;margin:4px;padding:8px 14px;background-color:${background};border-radius:6px;color:#ffffff;text-decoration:none;text-align:center;font:700 13px/18px Arial,sans-serif"><span style="color:#ffffff">${content}</span></a>`;
}

export function renderMail(course, settings, forGmail = false) {
  const c = courses[course];
  const subject = 'Próximo curso de ' + c.name + ' – ' + settings.convocatoria;
  const { name, intro, benefits, extra, professional } = c;
  const date = escape(settings.convocatoria);
  const startOut = formatDate(settings.inicio);
  const examOut = formatDate(settings.examen);
  const hoursOut = escape(settings.horario);
  const logo = forGmail ? 'cid:bigboy-nautica-logo' : 'data:image/png;base64,' + logoBase64;
  const article = `<article><header><img alt="Bigboy Náutica" src="${logo}">Escuela Náutica · Port de Pollença</header><div class="body"><h1>¡Sigue navegando con nosotros!</h1><div class="course" id="name">${name}</div><p class="sub">Próxima convocatoria · <span id="date">${date}</span></p><p>Hola,</p><p id="intro">${intro}</p><p>En Bigboy Náutica nos encantaría volver a contar contigo.</p><strong>¿Qué te permite esta titulación?</strong><p id="benefits">${benefits}</p><div style="border-left:2px solid #a9cad9;padding:2px 0 2px 12px;margin:18px 0;color:#43586b;font:14px/1.5 Arial,sans-serif"><strong style="color:#164b72">${professionalHeading}</strong><p id="professional" style="margin:3px 0 0">${professional}</p></div><section class="schedule"><strong>▣ Fechas y horarios del curso</strong><hr><p><small>Inicio de las clases</small><b id="startOut">${startOut}</b></p><p><small>Fecha de examen</small><b id="examOut">${examOut}</b></p><hr><p><small>Horario de clases</small><b id="hoursOut">${hoursOut}</b></p><p id="extra"${c.extra ? "" : " hidden"}>${extra}</p><small>Port de Pollença · Mallorca</small></section><p>Ya puedes realizar tu inscripción online. Si tienes cualquier duda sobre el curso, las prácticas o la titulación, estaremos encantados de atenderte.</p><div align="center" style="text-align:center;margin:14px 0">${emailButton('https://bbnaegeri.github.io/inscripcion-bigboy/index_supabase.html', 'INSCRÍBETE AHORA', '#164b72')}</div><p class="center" style="text-align:center;margin:16px 0 6px"><b>¿Hablamos?</b></p><div align="center" style="text-align:center;margin-bottom:12px">${emailButton('https://wa.me/34677875042', 'WhatsApp Pilar<br>677 875 042', '#176346')} ${emailButton('https://wa.me/34606085536', 'WhatsApp Rafa<br>606 085 536', '#176346')}</div><p><b>¡Nos vemos en el mar!</b></p><p>Pilar y Rafa<br>Equipo Bigboy Náutica</p><p class="center"><a href="https://www.bigboynautica.com">www.bigboynautica.com</a></p><footer>Si no deseas recibir más información comercial sobre nuestros cursos, puedes solicitar la baja respondiendo a este correo.</footer></div></article>`;
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>${designCss}</style></head><body><main>${article}</main></body></html>`;
  return { subject, html, article };
}
