// Las etiquetas de un dominio público van separadas por puntos.
const dominioPublico = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/i;
const sustituciones = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's' };
const insultosEnCompuestos = /bolud[oa]|pelotud[oa]|conchud[oa]|pendej[oa]|hij[oa](?:de)?puta|gilipollas|mierda/;
const insultosCortos = /^(?:put[oa]|forr[oa]|hdp|idiota|imbecil|tarad[oa]|carajo|gil)s?$/;

function contieneInsulto(texto) {
  const normal = texto.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '');
  const variantes = [normal, normal.replace(/[013457@$]/g, c => sustituciones[c])];
  return variantes.some(variante => {
    const palabras = variante.match(/[a-z]+/g) || [];
    const unido = palabras.join('').replace(/(.)\1+/g, '$1');
    // Las palabras cortas se comparan enteras para admitir «computadora».
    return insultosEnCompuestos.test(palabras.join('')) || insultosEnCompuestos.test(unido) ||
      palabras.some(p => insultosCortos.test(p)) || insultosCortos.test(palabras.join('')) ||
      insultosCortos.test(unido);
  });
}

export function validarRegistro(correo, clave) {
  const [local, dominio, extra] = correo.split('@');
  if (!local || !dominio || extra !== undefined || local.length > 64 || correo.length > 254 ||
      /\s/.test(local) || local.startsWith('.') || local.endsWith('.') || local.includes('..') ||
      !dominioPublico.test(dominio)) {
    throw Object.assign(new Error('Correo inválido'), { code: 'registro/correo' });
  }
  if ([local, ...dominio.split('.'), clave].some(contieneInsulto)) {
    throw Object.assign(new Error('Palabra no permitida'), { code: 'registro/palabra' });
  }
}
