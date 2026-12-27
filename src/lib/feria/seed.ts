import { PERFIL_KEYS, PERFILES_MAP } from "./constants";
import { emptyMeta, makeReqs } from "./logic";
import type {
  CatalogReq,
  ChildExp,
  ExpedienteTipo,
  MasterExp,
  Meta,
  ReqData,
} from "./types";

interface ChildSeed {
  fecha: string;
  nombre: string;
  escenario?: string;
  horario?: string;
  artistas?: string;
  externalJurisdiction?: boolean;
  pulepCode?: string;
  perfil?: string;
  metadatos?: Partial<Meta>;
  reqOverrides?: Record<string, Partial<ReqData>>;
}

interface MasterSeed {
  tipo: ExpedienteTipo;
  nombre: string;
  escenario: string;
  startDate: string;
  endDate?: string;
  horario: string;
  perfil: string;
  artistas?: string;
  metadatos?: Partial<Meta>;
  reqOverrides?: Record<string, Partial<ReqData>>;
  hijos?: ChildSeed[];
}

export const buildInitialCatalog = (): CatalogReq[] => {
  const raw: Omit<CatalogReq, "activo" | "perfilesDefault">[] = [
    {
      id: "R01",
      num: 1,
      shortName: "PULEP",
      name: "C\xF3digo PULEP MinCultura + Listado de Repertorio",
      entity: "Ministerio de Cultura",
      critical: true,
      scope: "hijo",
      itinerantScope: "hijo",
    },
    {
      id: "R02",
      num: 2,
      shortName: "Parafiscal",
      name: "Certificado Contribuci\xF3n Parafiscal MinCultura",
      entity: "Ministerio de Cultura",
      critical: false,
      scope: "hijo",
      itinerantScope: "hijo",
    },
    {
      id: "R03",
      num: 3,
      shortName: "Productor",
      name: "Certificado Productores Espect\xE1culos P\xFAblicos MinCultura",
      entity: "Ministerio de Cultura",
      critical: false,
      scope: "padre",
      itinerantScope: "padre",
    },
    {
      id: "R04",
      num: 4,
      shortName: "Socorro/APH",
      name: "Certificaci\xF3n Organismo de Socorro APH y Ambulancia (ByR, GER, Cruz Roja, Defensa Civil)",
      entity: "Organismo de Socorro",
      critical: true,
      scope: "hibrido",
      itinerantScope: "hijo",
    },
    {
      id: "R05",
      num: 5,
      shortName: "EMAS",
      name: "Certificaci\xF3n EMAS (Empresa Metropolitana de Aseo)",
      entity: "EMAS",
      critical: false,
      scope: "padre",
      itinerantScope: "hijo",
    },
    {
      id: "R06",
      num: 6,
      shortName: "Aval UGR",
      name: "Aval Unidad de Gesti\xF3n del Riesgo - UGR",
      entity: "UGR Manizales",
      critical: true,
      scope: "hibrido",
      itinerantScope: "hijo",
    },
    {
      id: "R07",
      num: 7,
      shortName: "Polic\xEDa",
      name: "Aval de Acompa\xF1amiento Polic\xEDa Nacional",
      entity: "Polic\xEDa Metropolitana",
      critical: true,
      scope: "hibrido",
      itinerantScope: "hijo",
    },
    {
      id: "R08",
      num: 8,
      shortName: "Der. Autor",
      name: "Paz y Salvo Derechos de Autor (SAYCO / ACINPRO)",
      entity: "SAYCO / ACINPRO",
      critical: false,
      scope: "hijo",
      itinerantScope: "hijo",
    },
    {
      id: "R09",
      num: 9,
      shortName: "P\xF3liza RCE",
      name: "P\xF3liza Responsabilidad Civil Extracontractual (RCE - Municipio de Manizales y terceros, SMMLV)",
      entity: "Aseguradora",
      critical: true,
      scope: "hibrido",
      itinerantScope: "hijo",
    },
    {
      id: "R10",
      num: 10,
      shortName: "Espacio",
      name: "Certificado Alquiler o Pr\xE9stamo del Espacio",
      entity: "Administrador Escenario",
      critical: false,
      scope: "padre",
      itinerantScope: "hijo",
    },
    {
      id: "R11",
      num: 11,
      shortName: "Log\xEDstica",
      name: "Certificado Entidad Encargada de la Log\xEDstica",
      entity: "Empresa de Log\xEDstica",
      critical: false,
      scope: "padre",
      itinerantScope: "hijo",
    },
    {
      id: "R12",
      num: 12,
      shortName: "Salud Mun.",
      name: "Certificado Secretar\xEDa de Salud Municipal",
      entity: "Sec. Salud Municipal",
      critical: false,
      scope: "padre",
      itinerantScope: "hijo",
    },
    {
      id: "R13",
      num: 13,
      shortName: "C\xE1mara Com.",
      name: "Certificado de Existencia y Representaci\xF3n Legal",
      entity: "C\xE1mara de Comercio",
      critical: false,
      scope: "padre",
      itinerantScope: "padre",
    },
    {
      id: "R14",
      num: 14,
      shortName: "Fiebre Amar.",
      name: "Plan de Fiebre Amarilla (Sec. Salud P\xFAblica - eventosfiebreamarillamzl@gmail.com)",
      entity: "Sec. Salud P\xFAblica",
      critical: false,
      scope: "padre",
      itinerantScope: "hijo",
    },
    {
      id: "R15",
      num: 15,
      shortName: "Movilidad",
      name: "Aval Secretar\xEDa de Movilidad (Control flujo vehicular / cierres)",
      entity: "Sec. de Movilidad",
      critical: true,
      scope: "hibrido",
      itinerantScope: "hijo",
    },
    {
      id: "R16",
      num: 16,
      shortName: "Promotora",
      name: "Aval Promotora de Eventos y Turismo S.A.S. (Feria de Manizales)",
      entity: "Promotora de Eventos",
      critical: false,
      scope: "padre",
      itinerantScope: "padre",
    },
    {
      id: "R17",
      num: 17,
      shortName: "Rentas",
      name: "Paz y Salvo Unidad de Rentas Municipio de Manizales (Paga o Gratuito)",
      entity: "Unidad de Rentas",
      critical: false,
      scope: "hijo",
      itinerantScope: "hijo",
    },
    {
      id: "R18",
      num: 18,
      shortName: "ICA/Animal",
      name: "Permiso ICA y Protocolo de Bienestar Animal",
      entity: "ICA / Medio Ambiente",
      critical: true,
      scope: "hibrido",
      itinerantScope: "hijo",
    },
    {
      id: "R19",
      num: 19,
      shortName: "Pirot./Dron",
      name: "Plan de Pirotecnia, Bomberos y Permiso Aerocivil Drones",
      entity: "Aerocivil / Bomberos",
      critical: true,
      scope: "hijo",
      itinerantScope: "hijo",
    },
    {
      id: "R20",
      num: 20,
      shortName: "Bomberos",
      name: "Concepto T\xE9cnico Cuerpo Oficial de Bomberos",
      entity: "Cuerpo de Bomberos",
      critical: false,
      scope: "padre",
      itinerantScope: "hijo",
    },
    {
      id: "R21",
      num: 21,
      shortName: "Esp. P\xFAblico",
      name: "Permiso de Ocupaci\xF3n de Espacio P\xFAblico",
      entity: "Planeaci\xF3n / Gobierno",
      critical: false,
      scope: "padre",
      itinerantScope: "hijo",
    },
  ];
  return raw.map((r) => ({
    ...r,
    activo: true,
    perfilesDefault: PERFIL_KEYS.filter((pk) =>
      PERFILES_MAP[pk].reqs.includes(r.id),
    ),
  }));
};

export const buildInitialDataset = (catalog: CatalogReq[]): MasterExp[] => {
  const masters: MasterExp[] = [];
  let mSeq = 1;
  let cSeq = 1;
  const addMaster = ({
    tipo,
    nombre,
    escenario,
    startDate,
    endDate,
    horario,
    perfil,
    artistas = "",
    metadatos = {},
    reqOverrides = {},
    hijos = [],
  }: MasterSeed) => {
    const id = `M-${String(mSeq++).padStart(3, "0")}`;
    const builtHijos: ChildExp[] = hijos.map((h) => ({
      id: `H-${String(cSeq++).padStart(3, "0")}`,
      parentId: id,
      fecha: h.fecha,
      nombre: h.nombre,
      escenario: h.escenario || escenario,
      horario: h.horario || horario,
      artistas: h.artistas || "",
      externalJurisdiction: Boolean(h.externalJurisdiction),
      pulepCode: h.pulepCode || "",
      metadatos: emptyMeta(h.metadatos || {}),
      requisitos: makeReqs(
        h.perfil || perfil,
        catalog,
        h.reqOverrides || {},
        null,
        tipo,
      ),
      requisitosPersonalizados: [],
    }));
    masters.push({
      id,
      tipo,
      nombre,
      escenario,
      startDate,
      endDate: endDate || startDate,
      horario,
      perfil,
      artistas,
      metadatos: emptyMeta(metadatos),
      requisitos: makeReqs(
        perfil,
        catalog,
        reqOverrides,
        tipo === "marco_funciones" || tipo === "itinerante" ? tipo : null,
        null,
      ),
      requisitosPersonalizados: [],
      hijos: builtHijos,
    });
  };
  const continuos = [
    [
      "Bulevares Experiencia ILC",
      "Bulevares ILC - Batall\xF3n, Cable, Chipre",
      "2027-01-02",
      "2027-01-09",
      "2:00 p.m. - 1:00 a.m. (Ene 7-9 hasta 3:00 a.m. cubierto por Decreto de Horarios)",
      "feria_comercial",
      "",
    ],
    [
      "Bulevar Aguardiente Cristal Verde",
      "Mirador de Niza - Sector Mil\xE1n",
      "2027-01-02",
      "2027-01-09",
      "2:00 p.m. - 1:00 a.m.",
      "feria_comercial",
      "",
    ],
    [
      "Feria Popular, Comercial y Microempresarial",
      "Plazoleta Palacio de Bellas Artes - Chipre",
      "2027-01-02",
      "2027-01-10",
      "9:00 a.m. - 9:00 p.m.",
      "feria_comercial",
      "",
    ],
    [
      "Expo - Comercial 2027",
      "Parque Caldas",
      "2027-01-02",
      "2027-01-10",
      "9:00 a.m. - 9:00 p.m.",
      "feria_comercial",
      "",
    ],
    [
      "Feria Artesanal Manizales - El Arte Hecho a Mano",
      "Expoferias",
      "2027-01-02",
      "2027-01-10",
      "10:00 a.m. - 7:30 p.m.",
      "feria_comercial",
      "",
    ],
    [
      "Expoarte: Viva el Arte, Viva la Feria",
      "Teatro Fundadores - Sala Cumanday",
      "2027-01-04",
      "2027-01-10",
      "9:00 a.m. - 7:00 p.m.",
      "cultural_teatro",
      "",
    ],
    [
      "Un Tango por Manizales - Simplemente Tango",
      "Ecoparque Los Yarumos",
      "2027-01-04",
      "2027-01-05",
      "9:00 a.m. / 2:00 p.m. - 7:00 p.m.",
      "cultural_teatro",
      "",
    ],
    [
      "\xA1Ay Tango! Una Feria con Alma",
      "Calle del Tango - Calle 24 Centro Hist\xF3rico",
      "2027-01-07",
      "2027-01-09",
      "3:00 p.m. - 8:00 p.m.",
      "cultural_teatro",
      "",
    ],
    [
      "Espacios No Convencionales",
      "Terminal de Transportes y Estaciones Cable A\xE9reo",
      "2027-01-03",
      "2027-01-09",
      "7:00 a.m. - 12:00 m.",
      "cultural_teatro",
      "",
    ],
    [
      "Tobog\xE1n Arco\xEDris y Diversi\xF3n Acu\xE1tica",
      "Bosque Popular El Prado - Zona Aer\xF3bicos/Arenero",
      "2027-01-03",
      "2027-01-08",
      "9:00 a.m. - 5:00 p.m.",
      "feria_comercial",
      "",
    ],
    [
      "Galer\xEDa de Arte Organizaci\xF3n La Red",
      "Hotel Escorial - Sal\xF3n Bol\xEDvar",
      "2027-01-03",
      "2027-01-10",
      "9:00 a.m. - 7:00 p.m.",
      "cultural_teatro",
      "",
    ],
    [
      "Fondas y Arrier\xEDa - Programaci\xF3n Familiar Diurna",
      "Fondas y Arrier\xEDa",
      "2027-01-03",
      "2027-01-08",
      "11:00 a.m. - 3:00 p.m.",
      "feria_comercial",
      "Muestra Arriera, Caf\xE9 y Barismo, Almuerzo Familiar",
    ],
    [
      "Monarca Fest 2027",
      "Centro de Eventos Monarca",
      "2027-01-02",
      "2027-01-10",
      "10:00 a.m. - 6:00 p.m.",
      "feria_comercial",
      "Inflables, granja, muestra comercial, gastronom\xEDa",
    ],
    [
      "Museo Interactivo Samoga - Recorrido Interactivo",
      "Universidad Nacional - Frente Estadio Palogrande",
      "2027-01-04",
      "2027-01-10",
      "9:00-11:00 a.m. y 1:00-3:00 p.m.",
      "cultural_teatro",
      "",
    ],
    [
      "Comic Fest 2027",
      "Coliseo Universidad de Caldas",
      "2027-01-07",
      "2027-01-10",
      "10:00 a.m. - 7:30 p.m.",
      "feria_comercial",
      "",
    ],
    [
      "Feria de Arte Corporal",
      "Lugar por Confirmar o Definir",
      "2027-01-04",
      "2027-01-10",
      "2:00 p.m. - 9:00 p.m.",
      "feria_comercial",
      "",
    ],
    [
      "Feria de las Artes ARMA",
      "Casa de la Cultura Palogrande",
      "2027-01-05",
      "2027-01-10",
      "10:00 a.m. - 7:00 p.m.",
      "cultural_teatro",
      "",
    ],
    [
      "MZL Gamer 2027",
      "Coliseo Mayor Jorge Arango Uribe",
      "2027-01-07",
      "2027-01-10",
      "10:00 a.m. - 8:00 p.m.",
      "feria_comercial",
      "",
    ],
    [
      "MZL Entre Riendas - Exhibiciones Equinas",
      "Cancha Barrio La Asunci\xF3n",
      "2027-01-07",
      "2027-01-09",
      "2:00 p.m. - 9:00 p.m.",
      "taurino_equino",
      "Vaquer\xEDa, Alta Escuela, Caballo Criollo",
    ],
    [
      "Campeonato Regional de Paraesgrima",
      "Coliseo Menor Ram\xF3n Mar\xEDn Vargas",
      "2027-01-02",
      "2027-01-03",
      "8:00 a.m. - 9:00 a.m.",
      "deportivo",
      "",
    ],
    [
      "Torneo Internacional de Billar",
      "Coliseo Menor Ram\xF3n Mar\xEDn Vargas",
      "2027-01-03",
      "2027-01-10",
      "9:00 a.m. - 9:00 p.m. (Finales Ene 9\u201310)",
      "deportivo",
      "",
    ],
    [
      "Colossus Challenge 2027 - Inflable Gigante",
      "Bosque Popular El Prado",
      "2027-01-07",
      "2027-01-10",
      "9:00 a.m. - 5:00 p.m.",
      "deportivo",
      "",
    ],
    [
      "Campeonato Nacional de Ajedrez",
      "Bosque Popular El Prado",
      "2027-01-07",
      "2027-01-10",
      "8:00/9:00 a.m. - 8:00 p.m.",
      "deportivo",
      "",
    ],
    [
      "BMX Feria de Manizales 2027 (Entrenamientos y V\xE1lida)",
      "Bosque Popular El Prado - Pista BMX",
      "2027-01-08",
      "2027-01-09",
      "8:00 a.m. - 5:00 p.m.",
      "deportivo",
      "",
    ],
    [
      "Motociclismo - V\xE1lida Motovelocidad (Entrenamientos y Competencia)",
      "Bosque Popular El Prado - Pista Felipe Rojas",
      "2027-01-09",
      "2027-01-10",
      "8:00 a.m. - 5:00 p.m.",
      "deportivo",
      "",
    ],
    [
      "Campeonato Nacional de F\xFAtbol Infantil",
      "Canchas Arrayanes - Aranjuez - U. de Caldas",
      "2027-01-02",
      "2027-01-08",
      "8:00 a.m. - 6:00 p.m.",
      "deportivo",
      "",
    ],
    [
      "Baloncesto 3X3",
      "Unidad Deportiva Palogrande - Canchas 1, 2 y 3",
      "2027-01-02",
      "2027-01-03",
      "9:00 a.m. - 6:00 p.m.",
      "deportivo",
      "",
    ],
    [
      "Campeonato Regional de F\xFAtbol Femenino",
      "Cancha Baja Suiza",
      "2027-01-04",
      "2027-01-10",
      "8:00 a.m. - 6:00 p.m. (Semifinal Ene 9, Final Ene 10)",
      "deportivo",
      "",
    ],
    [
      "Torneo Nacional Ultimate Frisbee Femenino Vuelo Andino",
      "Cancha Vel\xF3dromo U. Caldas - Arrayanes - Bosque Popular",
      "2027-01-09",
      "2027-01-10",
      "7:00 a.m. - 10:00 p.m.",
      "deportivo",
      "",
    ],
    [
      "Downhill Urbano (Entrenamientos y Competencia)",
      "Sector Cervantes - Arrayanes (V\xEDa P\xFAblica)",
      "2027-01-08",
      "2027-01-09",
      "8:00 a.m. - 3:00 p.m.",
      "desfile_via",
      "",
    ],
    [
      "Torneo de Tenis",
      "Club Manizales - Sede Campestre",
      "2027-01-02",
      "2027-01-04",
      "8:00 a.m.",
      "deportivo",
      "",
    ],
  ];
  continuos.forEach(
    ([nombre, escenario, startDate, endDate, horario, perfil, artistas]) => {
      addMaster({
        tipo: "continuo",
        nombre,
        escenario,
        startDate,
        endDate,
        horario,
        perfil,
        artistas,
      });
    },
  );
  addMaster({
    tipo: "marco_funciones",
    nombre: "Fondas y Arrier\xEDa - Conciertos Nocturnos",
    escenario: "Fondas y Arrier\xEDa",
    startDate: "2027-01-03",
    endDate: "2027-01-08",
    horario: "4:00 p.m. - 3:00 a.m.",
    perfil: "espectaculo_masivo",
    metadatos: { acceso: "Con boleter\xEDa" },
    hijos: [
      {
        fecha: "2027-01-03",
        nombre: "Fondas - Luis Alberto Posada",
        artistas:
          "Luis Alberto Posada, Grupo Gama, Leandro Tejada by Grupo Baracoa",
      },
      {
        fecha: "2027-01-04",
        nombre: "Fondas - Viejoteca",
        artistas:
          "Dueto Buritic\xE1, Los Relicarios, Juanma Cano, Dueto Revelaci\xF3n, N\xE9ctar de Colombia, Mar\xEDa Jos\xE9 Gallego Ensamble",
      },
      {
        fecha: "2027-01-05",
        nombre: "Fondas - Old School",
        artistas:
          "Tr\xE9bol Clan, Yandar & Yostin, Drag\xF3n & Caballero, Sanalejo, Pasabordo, Grupo Palenque Son, Mateo Cardona",
      },
      {
        fecha: "2027-01-06",
        nombre: "Fondas - Noche Salsera",
        artistas:
          "Willy Garc\xEDa, Yan Collazo, J Hana y Combo Ideal, Tropicumbia",
      },
      {
        fecha: "2027-01-07",
        nombre: "Fondas - Vallenato y Vacile",
        artistas: "Alex Manga, Luister La Voz, Tradici\xF3n Vallenata",
      },
      {
        fecha: "2027-01-08",
        nombre: "Fondas - Mano a Mano El Charrito Negro y Fernando Burbano",
        artistas: "El Charrito Negro, Fernando Burbano, Memo Ospina",
      },
    ],
  });
  addMaster({
    tipo: "marco_funciones",
    nombre: "Carpa Ol\xE9 2027",
    escenario: "Centro de Eventos Monarca",
    startDate: "2027-01-03",
    endDate: "2027-01-08",
    horario: "7:00 p.m. - 3:00/3:30 a.m.",
    perfil: "espectaculo_masivo",
    metadatos: { acceso: "Con boleter\xEDa" },
    hijos: [
      {
        fecha: "2027-01-03",
        horario: "7:00 p.m. - 3:30 a.m.",
        nombre: "Carpa Ol\xE9 - Remate de Cabalgata",
        artistas: "Jhon Alex Casta\xF1o, El Andariego, Jhonny Rivera",
      },
      {
        fecha: "2027-01-04",
        horario: "7:00 p.m. - 3:00 a.m.",
        nombre: "Carpa Ol\xE9 - Old Reggaet\xF3n",
        artistas: "Old Reggaet\xF3n",
      },
      {
        fecha: "2027-01-05",
        horario: "7:00 p.m. - 3:00 a.m.",
        nombre: "Carpa Ol\xE9 - Nanpa B\xE1sico",
        artistas: "Nanpa B\xE1sico",
      },
      {
        fecha: "2027-01-06",
        horario: "7:00 p.m. - 3:00 a.m.",
        nombre: "Carpa Ol\xE9 - Pop Festival",
        artistas: "Piso 21, Pasabordo",
      },
      {
        fecha: "2027-01-07",
        horario: "7:00 p.m. - 3:30 a.m.",
        nombre: "Carpa Ol\xE9 - Noche de Salsa",
        artistas: "Grupo Niche",
      },
      {
        fecha: "2027-01-08",
        horario: "7:00 p.m. - 3:30 a.m.",
        nombre: "Carpa Ol\xE9 - Festival Vallenato",
        artistas: "Nelson Vel\xE1squez, Hebert Vargas, Jean Carlos Centeno",
      },
    ],
  });
  addMaster({
    tipo: "marco_funciones",
    nombre: "Temporada Taurina 2027",
    escenario: "Plaza de Toros Monumental de Manizales",
    startDate: "2027-01-04",
    endDate: "2027-01-10",
    horario: "3:30 p.m. - 6:30 p.m.",
    perfil: "taurino_equino",
    metadatos: { acceso: "Con boleter\xEDa" },
    hijos: [
      {
        fecha: "2027-01-04",
        nombre: "Corrida Mixta - Ganader\xEDa Salento",
        artistas: "Ganader\xEDa Salento",
      },
      {
        fecha: "2027-01-05",
        nombre: "1\xAA Corrida de Abono - Ganader\xEDa Mondo\xF1edo",
        artistas: "Ganader\xEDa Mondo\xF1edo",
      },
      {
        fecha: "2027-01-06",
        nombre: "2\xAA Corrida de Abono - Ganader\xEDa Las Ventas",
        artistas: "Ganader\xEDa Las Ventas",
      },
      {
        fecha: "2027-01-07",
        nombre: "3\xAA Corrida de Abono - Ganader\xEDa Santa B\xE1rbara",
        artistas: "Ganader\xEDa Santa B\xE1rbara",
      },
      {
        fecha: "2027-01-08",
        horario: "7:00 p.m.",
        nombre: "Festival Taurino - Ganader\xEDa Ernesto Guti\xE9rrez",
        artistas: "Ganader\xEDa Ernesto Guti\xE9rrez",
      },
      {
        fecha: "2027-01-09",
        nombre: "4\xAA Corrida de Abono - Ganader\xEDa Juan Bernardo Caicedo",
        artistas: "Ganader\xEDa Juan Bernardo Caicedo",
      },
      {
        fecha: "2027-01-10",
        nombre: "5\xAA Corrida de Abono - Ganader\xEDa Ernesto Guti\xE9rrez",
        artistas: "Ganader\xEDa Ernesto Guti\xE9rrez",
      },
    ],
  });
  addMaster({
    tipo: "marco_funciones",
    nombre: "Feria de Caf\xE9s Especiales",
    escenario: "Plazoleta Facultad de Arquitectura UNAL",
    startDate: "2027-01-07",
    endDate: "2027-01-10",
    horario: "11:00 a.m. - 7:00 p.m.",
    perfil: "feria_comercial",
    hijos: [
      {
        fecha: "2027-01-07",
        nombre: "Caf\xE9s Especiales D\xEDa 1 - Retro Live Band",
        artistas: "Retro Live Band",
      },
      {
        fecha: "2027-01-08",
        nombre:
          "Caf\xE9s Especiales D\xEDa 2 - Mulato Ensamble y D\xFAo Vientos",
        artistas: "Mulato Ensamble, D\xFAo Vientos Colombianos",
      },
      {
        fecha: "2027-01-09",
        nombre: "Caf\xE9s Especiales D\xEDa 3 - Los Due\xF1os de la Parranda",
        artistas: "Los Due\xF1os de la Parranda, Tributo a Raphael Yo Me Llamo",
      },
      {
        fecha: "2027-01-10",
        horario: "10:00 a.m. - 7:00 p.m.",
        nombre: "Caf\xE9s Especiales D\xEDa 4 - Diana \xC1ngel",
        artistas: "Diana \xC1ngel",
      },
    ],
  });
  addMaster({
    tipo: "marco_funciones",
    nombre: "Centro Cultural Universitario Rogelio Salmona",
    escenario: "Calle 64B #25-65 - CCU Rogelio Salmona",
    startDate: "2027-01-05",
    endDate: "2027-01-08",
    horario: "10:00 a.m. - 8:00 p.m.",
    perfil: "cultural_teatro",
    hijos: [
      {
        fecha: "2027-01-05",
        nombre: "Apertura Exposici\xF3n Glaciar y Show de Luces Terrazas",
        artistas: "Conversatorio GIEV, Documental Sanber, Show pisos 4 y 5",
      },
      {
        fecha: "2027-01-06",
        nombre: "Recorrido Glaciar y Concierto Orquesta Sinf\xF3nica de Caldas",
        artistas: "Conversatorio Carlos-Enrique Ruiz, Libro Cuerpiversas",
      },
      {
        fecha: "2027-01-07",
        nombre: "Conversatorio PNN Los Nevados y Coffee Party",
        artistas: "Mel\xF3manos World Music, DJ Felipe Orjuela",
      },
      {
        fecha: "2027-01-08",
        nombre:
          "Taller Vulcanolog\xEDa, Arte Corporal y Concierto Gato 'e Monte",
        artistas: "Gato 'e Monte",
      },
    ],
  });
  addMaster({
    tipo: "marco_funciones",
    nombre: "Temporada Teatro Torre\xF3n",
    escenario: "Teatro Torre\xF3n - Cra 10 # 12B-65",
    startDate: "2027-01-06",
    endDate: "2027-01-09",
    horario: "7:00 p.m. - 9:00 p.m.",
    perfil: "cultural_teatro",
    hijos: [
      {
        fecha: "2027-01-06",
        horario: "7:30 p.m. - 9:00 p.m.",
        nombre: "Obra: Dios Escupe las Estrellas - Teatro Profano",
      },
      {
        fecha: "2027-01-07",
        horario: "7:30 p.m. - 9:00 p.m.",
        nombre: "Noche de Stand Up: Pamela Ospina Desobediente",
      },
      {
        fecha: "2027-01-08",
        horario: "7:00 p.m. - 9:00 p.m.",
        nombre: "Obra: Mejor Me Quedo Sola - Kinestiando",
      },
      {
        fecha: "2027-01-09",
        horario: "10:30 a.m.",
        nombre: "Obra: Un H\xE9roe Ha Nacido - Dos para el Infierno",
      },
    ],
  });
  addMaster({
    tipo: "marco_funciones",
    nombre: "Cine en Feria para Ni\xF1os y Talleres",
    escenario: "Auditorio Olimpia - Teatro Los Fundadores",
    startDate: "2027-01-04",
    endDate: "2027-01-09",
    horario: "11:00 a.m. - 5:00 p.m.",
    perfil: "cultural_teatro",
    hijos: [
      {
        fecha: "2027-01-04",
        horario: "11:00 a.m. y 3:00 p.m.",
        nombre: "Cine D\xEDa 1: Minuscule y Tres Hermanas (con directora)",
      },
      {
        fecha: "2027-01-05",
        horario: "11:00 a.m.-1:00 p.m. y 3:00-5:00 p.m.",
        nombre: "Cine D\xEDa 2: Zootopia 2 y Le Chant des for\xEAts",
      },
      {
        fecha: "2027-01-06",
        horario: "11:00 a.m.-1:00 p.m. y 3:00-5:00 p.m.",
        nombre: "Cine D\xEDa 3: Hoppers y Familia en Renta",
      },
      {
        fecha: "2027-01-07",
        horario: "3:00 p.m.",
        nombre: "Cine D\xEDa 4: De la Com\xE9die-Fran\xE7aise",
      },
      {
        fecha: "2027-01-08",
        horario: "3:00 p.m.",
        nombre: "Cine D\xEDa 5: KMKZ: Salvaje, Libre y Valiente (con director)",
      },
      {
        fecha: "2027-01-09",
        horario: "11:00 a.m., 1:00, 3:00 y 5:00 p.m.",
        nombre:
          "Cine D\xEDa 6: Taller Creativo y Franja Realizadores Locales y Regionales",
      },
    ],
  });
  addMaster({
    tipo: "itinerante",
    nombre: "Feria en Tu Barrio y Tu Vereda - Conciertos",
    escenario: "Barrios y Veredas de Manizales (10 paradas)",
    startDate: "2027-01-02",
    endDate: "2027-01-10",
    horario: "4:00 p.m. / 6:30 p.m. - 11:00 p.m.",
    perfil: "espectaculo_masivo",
    hijos: [
      {
        fecha: "2027-01-02",
        horario: "4:00 p.m. - 11:00 p.m.",
        nombre: "Feria en Tu Barrio - Barrio La Linda",
        escenario: "Barrio La Linda",
        artistas: "Los de Yolomb\xF3 y artistas locales",
      },
      {
        fecha: "2027-01-03",
        horario: "4:00 p.m. - 11:00 p.m.",
        nombre: "Feria en Tu Vereda - Vereda Alto Tablazo",
        escenario: "Vereda Alto Tablazo",
        artistas: "Dora Libia y artistas locales",
      },
      {
        fecha: "2027-01-04",
        horario: "6:30 p.m. - 11:00 p.m.",
        nombre: "Feria en Tu Barrio - Barrio Puertas del Sol",
        escenario: "Barrio Puertas del Sol",
        artistas: "Dueto Buritic\xE1 y artistas locales",
      },
      {
        fecha: "2027-01-05",
        horario: "6:30 p.m. - 11:00 p.m.",
        nombre: "Feria en Tu Barrio - Barrio Bengala",
        escenario: "Barrio Bengala",
        artistas: "Hern\xE1n Dar\xEDo y los Muchachos Decentes y locales",
      },
      {
        fecha: "2027-01-06",
        horario: "6:30 p.m. - 11:00 p.m.",
        nombre: "Feria en Tu Barrio - Barrio F\xE1tima",
        escenario: "Barrio F\xE1tima",
        artistas: "La T\xEDpica RA7 y artistas locales",
      },
      {
        fecha: "2027-01-07",
        horario: "6:30 p.m. - 11:00 p.m.",
        nombre: "Feria en Tu Barrio - Barrio La Enea",
        escenario: "Barrio La Enea",
        artistas: "Dimensi\xF3n Latina y artistas locales",
      },
      {
        fecha: "2027-01-08",
        horario: "7:00 p.m. - 11:00 p.m.",
        nombre: "Feria en Tu Barrio - Barrio La Sultana",
        escenario: "Barrio La Sultana",
        artistas: "El Chico Jaramillo y artistas locales",
      },
      {
        fecha: "2027-01-09",
        horario: "4:00 p.m. - 11:00 p.m.",
        nombre: "Feria en Tu Vereda - Vereda Cuchilla del Salado",
        escenario: "Vereda Cuchilla del Salado",
        artistas: "Pablo Ocampo y artistas locales",
      },
      {
        fecha: "2027-01-10",
        horario: "4:00 p.m. - 11:00 p.m.",
        nombre: "Feria en Tu Vereda - Vereda La Caba\xF1a",
        escenario: "Vereda La Caba\xF1a",
        artistas: "La Sonora Dinamita y artistas locales",
      },
      {
        fecha: "2027-01-10",
        horario: "4:00 p.m. - 11:00 p.m.",
        nombre: "Feria en Tu Vereda - Vereda La Cuchilla del Salado (Cierre)",
        escenario: "Vereda La Cuchilla del Salado",
        artistas:
          "Argemiro Jaramillo, Los Duros del Despecho, Orquesta Calle Sexta",
      },
    ],
  });
  addMaster({
    tipo: "itinerante",
    nombre: "Festival de la Trova en Barrios",
    escenario: "Barrios de Manizales (4 paradas)",
    startDate: "2027-01-04",
    endDate: "2027-01-07",
    horario: "2:00 p.m. - 6:00 p.m.",
    perfil: "espectaculo_masivo",
    hijos: [
      {
        fecha: "2027-01-04",
        nombre: "Festival Regional de la Trova - Puertas del Sol",
        escenario: "Barrio Puertas del Sol",
      },
      {
        fecha: "2027-01-05",
        nombre: "Final Regional Festival de la Trova - Bengala",
        escenario: "Barrio Bengala",
      },
      {
        fecha: "2027-01-06",
        nombre: "1\xAA Eliminatoria Nacional Trova - F\xE1tima",
        escenario: "Barrio F\xE1tima",
      },
      {
        fecha: "2027-01-07",
        nombre: "2\xAA Eliminatoria Nacional Trova - La Enea",
        escenario: "Barrio La Enea",
      },
    ],
  });
  addMaster({
    tipo: "itinerante",
    nombre: "Sobre Ruedas - Carros de Balineras 2027",
    escenario: "V\xEDas P\xFAblicas Manizales (4 etapas)",
    startDate: "2027-01-06",
    endDate: "2027-01-09",
    horario: "9:00 a.m. - 11:00 a.m.",
    perfil: "desfile_via",
    hijos: [
      {
        fecha: "2027-01-06",
        nombre: "Etapa 1 - Sector La Sultana",
        escenario: "Sector La Sultana",
      },
      {
        fecha: "2027-01-07",
        nombre: "Etapa 2 - Sector Batall\xF3n",
        escenario: "Sector Batall\xF3n",
      },
      {
        fecha: "2027-01-08",
        nombre: "Etapa 3 - Sector Plaza de Toros",
        escenario: "Sector Plaza de Toros",
      },
      {
        fecha: "2027-01-09",
        nombre: "Etapa 4 - Sector Chipre",
        escenario: "Sector Chipre",
      },
    ],
  });
  addMaster({
    tipo: "itinerante",
    nombre: "XXIV Campeonato Nacional de F\xFAtbol de Sal\xF3n",
    escenario: "Barrios Las Colinas y El Guamal",
    startDate: "2027-01-05",
    endDate: "2027-01-09",
    horario: "4:00 p.m. - 10:00 p.m.",
    perfil: "deportivo",
    hijos: [
      {
        fecha: "2027-01-05",
        horario: "4:00 p.m. - 10:00 p.m.",
        nombre: "Jornada 1 - Las Colinas y El Guamal",
        escenario: "Barrios Las Colinas y El Guamal",
      },
      {
        fecha: "2027-01-06",
        horario: "4:00 p.m. - 10:00 p.m.",
        nombre: "Jornada 2 - Barrio Las Colinas",
        escenario: "Barrio Las Colinas",
      },
      {
        fecha: "2027-01-07",
        horario: "4:00 p.m. - 10:00 p.m.",
        nombre: "Jornada 3 - Barrio Las Colinas",
        escenario: "Barrio Las Colinas",
      },
      {
        fecha: "2027-01-08",
        horario: "5:00 p.m. - 10:00 p.m.",
        nombre: "Cruzados - Barrio El Guamal",
        escenario: "Barrio El Guamal",
      },
      {
        fecha: "2027-01-09",
        horario: "5:00 p.m. - 10:00 p.m.",
        nombre: "Final - Barrio El Guamal",
        escenario: "Barrio El Guamal",
      },
    ],
  });
  addMaster({
    tipo: "itinerante",
    nombre: "Agenda Protocolaria Reinado Internacional del Caf\xE9 55\xAA",
    escenario: "M\xFAltiples Sedes (Manizales y Caldas)",
    startDate: "2027-01-03",
    endDate: "2027-01-09",
    horario: "Seg\xFAn agenda diaria",
    perfil: "reinado",
    hijos: [
      {
        fecha: "2027-01-03",
        horario: "8:00 a.m. - 11:00 a.m.",
        nombre: "Visita Reserva R\xEDo Blanco",
        escenario: "Reserva Ecol\xF3gica R\xEDo Blanco",
        artistas: "Juan Ricardo Versa",
      },
      {
        fecha: "2027-01-03",
        horario: "12:00 m. - 1:30 p.m.",
        nombre: "Almuerzo Restaurante Fog\xF3n de Palo",
        escenario: "Restaurante Fog\xF3n de Palo",
      },
      {
        fecha: "2027-01-03",
        horario: "2:00 p.m. - 3:00 p.m.",
        nombre: "Visita Municipio de Neira",
        escenario: "Parque Central - Neira",
        externalJurisdiction: true,
      },
      {
        fecha: "2027-01-03",
        horario: "6:00 p.m. - 7:00 p.m.",
        nombre: "Rueda de Prensa y Recorrido Cable A\xE9reo",
        escenario: "Cable A\xE9reo - Estaci\xF3n C\xE1mbulos",
      },
      {
        fecha: "2027-01-03",
        horario: "7:30 p.m. - 9:00 p.m.",
        nombre: "Cena Restaurante Prodigio Gastrobar",
        escenario: "Restaurante Prodigio Gastrobar",
      },
      {
        fecha: "2027-01-04",
        horario: "2:30 p.m. - 4:00 p.m.",
        nombre: "Visita Despacho Alcald\xEDa de Manizales",
        escenario: "Alcald\xEDa de Manizales",
      },
      {
        fecha: "2027-01-04",
        horario: "5:00 p.m. - 6:00 p.m.",
        nombre: "Visita Municipio de Villamar\xEDa",
        escenario: "Parque Central - Villamar\xEDa",
        externalJurisdiction: true,
      },
      {
        fecha: "2027-01-05",
        horario: "1:30 p.m. - 3:00 p.m.",
        nombre: "Almuerzo Gobernaci\xF3n de Caldas",
        escenario: "Club Manizales Sede Centro",
      },
      {
        fecha: "2027-01-05",
        horario: "4:00 p.m. - 6:00 p.m.",
        nombre: "Pasarela C.C. Parque Caldas",
        escenario: "Centro Comercial Parque Caldas",
      },
      {
        fecha: "2027-01-05",
        horario: "8:30 p.m. - 10:00 p.m.",
        nombre: "Cena Hotel Varuna",
        escenario: "Hotel Varuna",
      },
      {
        fecha: "2027-01-06",
        horario: "1:00 p.m. - 2:30 p.m.",
        nombre: "Almuerzo, Entrega de Llaves y Cord\xF3n de la Feria",
        escenario: "Hotel Termales El Oto\xF1o",
      },
      {
        fecha: "2027-01-06",
        horario: "7:00 p.m. - 9:00 p.m.",
        nombre: "Elecci\xF3n Reina de la Polic\xEDa y Cena",
        escenario: "Escuela de Carabineros Alejandro Guti\xE9rrez",
        artistas: "Beto Castilla",
      },
      {
        fecha: "2027-01-07",
        horario: "7:45 a.m. - 8:45 a.m.",
        nombre: "Visita Municipio de Palestina",
        escenario: "Parque Principal - Palestina",
        externalJurisdiction: true,
      },
      {
        fecha: "2027-01-07",
        horario: "9:15 a.m. - 11:15 a.m.",
        nombre: "Visita Chinchin\xE1 y Empresa Buend\xEDa",
        escenario: "Chinchin\xE1 / Empresa Buend\xEDa",
        externalJurisdiction: true,
      },
      {
        fecha: "2027-01-08",
        horario: "7:00 a.m. - 11:00 a.m.",
        nombre: "Visita PNN Los Nevados",
        escenario: "Parque Nacional Natural Los Nevados",
        externalJurisdiction: true,
      },
      {
        fecha: "2027-01-08",
        horario: "8:30 p.m. - 10:00 p.m.",
        nombre: "Cena Restaurante Granja Mar\xEDa",
        escenario: "Restaurante Granja Mar\xEDa",
      },
      {
        fecha: "2027-01-09",
        horario: "9:30 a.m. - 12:00 m.",
        nombre: "Entrevista con Jurado Calificador",
        escenario: "Hotel Sede",
      },
      {
        fecha: "2027-01-09",
        horario: "12:30 p.m. - 1:30 p.m.",
        nombre: "Almuerzo Candidatas y Jurado Calificador",
        escenario: "Restaurante Hotel Sede",
      },
    ],
  });
  addMaster({
    tipo: "unico",
    startDate: "2027-01-03",
    horario: "2:00 p.m. - 11:00 p.m.",
    nombre: "Noche de Salsa y Mel\xF3manos",
    escenario: "Estadio Palogrande - Escenario Principal",
    perfil: "espectaculo_masivo",
    artistas: "Orquesta Broadway, Charlie Aponte, Luigi Rodr\xEDguez",
  });
  addMaster({
    tipo: "unico",
    startDate: "2027-01-04",
    horario: "7:00 p.m. - 11:00 p.m.",
    nombre: "Gran Preg\xF3n de la Feria - Juanes",
    escenario: "Estadio Palogrande - Escenario Principal",
    perfil: "espectaculo_masivo",
    artistas: "Juanes",
  });
  addMaster({
    tipo: "unico",
    startDate: "2027-01-05",
    horario: "7:00 p.m. - 8:00 p.m.",
    nombre: "Juegos Piromusicales - Show de Drones",
    escenario: "Estadio Palogrande - Escenario Principal",
    perfil: "espectaculo_pirotecnia",
    artistas: "Show piromusical y drones",
  });
  addMaster({
    tipo: "unico",
    startDate: "2027-01-05",
    horario: "8:01 p.m. - 11:00 p.m.",
    nombre: "Noche Sinf\xF3nica & Plancha",
    escenario: "Estadio Palogrande - Escenario Principal",
    perfil: "espectaculo_masivo",
    artistas: "Orquesta Sinf\xF3nica de Caldas, \xC1ngela Carrasco, Fernanda",
  });
  addMaster({
    tipo: "unico",
    startDate: "2027-01-06",
    horario: "10:00 a.m. - 12:00 m.",
    nombre: "Desfile en Traje de Ba\xF1o Reinado Internacional del Caf\xE9",
    escenario: "Estadio Palogrande - Escenario Principal",
    perfil: "espectaculo_masivo",
    artistas: "Lorena Uzuriaga y Su Banda, Valeria Moreno y Su Banda",
  });
  addMaster({
    tipo: "unico",
    startDate: "2027-01-06",
    horario: "7:00 p.m. - 11:00 p.m.",
    nombre: "Noche Urbana",
    escenario: "Estadio Palogrande - Escenario Principal",
    perfil: "espectaculo_masivo",
    artistas: "Golpe a Golpe, De La Ghetto, Smith y La Butaca, Danny Santy",
  });
  addMaster({
    tipo: "unico",
    startDate: "2027-01-07",
    horario: "7:00 p.m. - 11:00 p.m.",
    nombre: "Noche Popular",
    escenario: "Estadio Palogrande - Escenario Principal",
    perfil: "espectaculo_masivo",
    artistas: "Joaqu\xEDn Guiller, El Andariego, Cris Montoya",
  });
  addMaster({
    tipo: "unico",
    startDate: "2027-01-08",
    horario: "6:00 p.m. - 11:30 p.m.",
    nombre: "Noche Vallenata",
    escenario: "Estadio Palogrande - Escenario Principal",
    perfil: "espectaculo_masivo",
    artistas: "Pipe Daza, Hebert Vargas, Jorge Celed\xF3n, Arnin Trujillo",
  });
  addMaster({
    tipo: "unico",
    startDate: "2027-01-09",
    horario: "4:00 p.m. - 3:30 a.m.",
    nombre: "Concierto La Gran Noche de la Feria",
    escenario: "Estadio Palogrande - Escenario Principal",
    perfil: "espectaculo_masivo",
    artistas:
      "Marc Anthony, \xD1ejo, Luis Alfonso, Jean Carlos Centeno, Andy Rivera, Brokix",
    metadatos: {
      radicadoGed: "I-TRA-SINT-2026-45139",
      oficioRespuesta: "S-CO-SINT-USC-2026-42582",
      productor: "Forward Music S.A.S.",
      repLegal: "Federico \xC1ngel Cuervo",
      correo: "administrativo@forwardmusic.co",
      aforo: "28000",
      polizaSmmlv: "250",
      acceso: "Con boleter\xEDa",
      fechaLimite: "2026-12-30",
      observaciones:
        "Oficio de requerimiento expedido el 30/11/2026 por Unidad de Seguridad Ciudadana (Asmed Heredia Ram\xEDrez). Alquiler escenario: Oficina Promotora de Eventos S.A.S.",
    },
    reqOverrides: {
      R01: {
        estado: "en_tramite",
        nota: "En tr\xE1mite c\xF3digo PULEP con repertorio.",
      },
      R02: { estado: "pendiente" },
      R03: { estado: "en_tramite" },
      R04: {
        estado: "en_tramite",
        nota: "En revisi\xF3n cobertura APH y ambulancias.",
      },
      R05: { estado: "pendiente" },
      R06: { estado: "en_tramite", nota: "Mesa t\xE9cnica UGR programada." },
      R07: {
        estado: "en_tramite",
        nota: "Reuni\xF3n PMU Polic\xEDa Metropolitana.",
      },
      R08: { estado: "pendiente" },
      R09: {
        estado: "pendiente",
        nota: "Requerida por 250 SMMLV beneficiario Municipio de Manizales y terceros.",
      },
      R10: {
        estado: "en_tramite",
        nota: "Oficina Promotora de Eventos S.A.S.",
      },
      R11: { estado: "pendiente" },
      R12: { estado: "pendiente" },
      R13: { estado: "en_tramite" },
      R14: {
        estado: "pendiente",
        nota: "Gestionar v\xEDa eventosfiebreamarillamzl@gmail.com",
      },
      R15: { estado: "pendiente" },
      R16: { estado: "en_tramite" },
      R17: { estado: "pendiente" },
    },
  });
  const mediaTorta = [
    [
      "2027-01-05",
      "Festival Somos Todos",
      "Tributo Manuel Medrano, Whitney Houston, Monoliro, Perkutos, Juli\xE1n Cardona",
    ],
    [
      "2027-01-06",
      "Festival Hip-Hop y Reggae - Granuja",
      "Granuja, La Pata Records, Pitu Mijo & La Bandola, Manila'Z",
    ],
    [
      "2027-01-07",
      "Festival de Orquestas",
      "Tributo Matancero, Son Bolero, Cumb\xF3n, Orquesta Iris, Jhonny Daza, Grupo Yar\xE9, Jhonny Palacio",
    ],
    [
      "2027-01-08",
      "Festival de Rock y Ska - Skampida",
      "Skampida, The Rowings, Coverinc, Familia Rockadura, Khimera, Sirius B, Sick Morgan",
    ],
    [
      "2027-01-10",
      "DJs Salseros - Leo Pati\xF1o",
      "Leo Pati\xF1o y Su Orquesta",
    ],
  ];
  mediaTorta.forEach(([fecha, nombre, artistas]) => {
    addMaster({
      tipo: "unico",
      startDate: fecha,
      horario: "2:00 p.m. - 11:00 p.m.",
      nombre,
      escenario: "Media Torta de Chipre",
      perfil: "espectaculo_masivo",
      artistas,
    });
  });
  const ernesto = [
    [
      "2027-01-05",
      "2:00 p.m. - 6:00 p.m.",
      "Festival del Adulto Mayor",
      "espectaculo_masivo",
      "",
    ],
    [
      "2027-01-05",
      "7:00 p.m. - 11:00 p.m.",
      "Festival Boleros y Cuerdas",
      "espectaculo_masivo",
      "Tr\xEDo Amor Latino, Tambor Hembra, Rondalla Caldas, Tr\xEDo Cumanday, Hermanos Uribe, Reminiscencia",
    ],
    [
      "2027-01-06",
      "2:00 p.m. - 11:00 p.m.",
      "Tango V\xEDa",
      "espectaculo_masivo",
      "Dueto Madera y Caf\xE9, Quinteto Arrabal",
    ],
    [
      "2027-01-07",
      "2:00 p.m. - 11:00 p.m.",
      "Encuentro Nacional de Tunas",
      "espectaculo_masivo",
      "",
    ],
    [
      "2027-01-08",
      "1:00 p.m. - 5:00 p.m.",
      "Chica Cristal",
      "espectaculo_masivo",
      "",
    ],
    [
      "2027-01-08",
      "6:00 p.m. - 11:00 p.m.",
      "Final Nacional del Festival de la Trova",
      "espectaculo_masivo",
      "",
    ],
    [
      "2027-01-10",
      "11:30 a.m. - 12:30 p.m.",
      "Retreta Pasodobles Banda Sinf\xF3nica Municipal",
      "cultural_teatro",
      "Banda Sinf\xF3nica Municipal de Manizales",
    ],
    [
      "2027-01-10",
      "1:00 p.m. - 11:00 p.m.",
      "Festival Joven",
      "espectaculo_masivo",
      "Nauj Project, Sir William Woodlow, Los Del Pil\xF3n, Besana, Tai El Genio, Bulis",
    ],
  ];
  ernesto.forEach(([fecha, horario, nombre, perfil, artistas]) => {
    addMaster({
      tipo: "unico",
      startDate: fecha,
      horario,
      nombre,
      escenario: "Parque Ernesto Guti\xE9rrez",
      perfil,
      artistas,
    });
  });
  addMaster({
    tipo: "unico",
    startDate: "2027-01-03",
    horario: "5:00 p.m. - 2:00 a.m.",
    nombre: "One Festival - Fiesta Electr\xF3nica",
    escenario: "Ecoparque Los Yarumos",
    perfil: "espectaculo_masivo",
  });
  addMaster({
    tipo: "unico",
    startDate: "2027-01-06",
    horario: "3:30 p.m. - 5:00 p.m.",
    nombre: "Concurso de Preparaci\xF3n de Caf\xE9 Candidatas Reinado",
    escenario: "Ecoparque Los Yarumos",
    perfil: "reinado",
  });
  addMaster({
    tipo: "unico",
    startDate: "2027-01-06",
    horario: "7:00 p.m. - 9:00 p.m.",
    nombre: "Festival Folcl\xF3rico",
    escenario: "Ecoparque Los Yarumos",
    perfil: "cultural_teatro",
  });
  addMaster({
    tipo: "unico",
    startDate: "2027-01-07",
    horario: "7:00 p.m. - 3:30 a.m.",
    nombre: "La Juerga",
    escenario: "Ecoparque Los Yarumos",
    perfil: "espectaculo_masivo",
  });
  addMaster({
    tipo: "unico",
    startDate: "2027-01-08",
    horario: "3:00 p.m. - 3:30 a.m.",
    nombre: "Sunset de Feria",
    escenario: "Ecoparque Los Yarumos",
    perfil: "espectaculo_masivo",
  });
  addMaster({
    tipo: "unico",
    startDate: "2027-01-09",
    horario: "6:00 p.m. - 8:00 p.m.",
    nombre:
      "Velada de Elecci\xF3n y Coronaci\xF3n Reinado Internacional del Caf\xE9 55\xAA",
    escenario: "Teatro Fundadores - Sala Cumanday",
    perfil: "espectaculo_masivo",
    artistas: "Guigo, Yandar & Yostin",
  });
  const desfiles = [
    [
      "2027-01-03",
      "9:30 a.m. - 8:00 p.m.",
      "Desfile a Caballo Feria de Manizales",
      "El Arenillo - Av. Centenario - Cra 23 - Cll 18 - Cra 22 - Fundadores - Av. Santander - CAI Cable - Laureles - San Rafael",
      "taurino_equino",
    ],
    [
      "2027-01-04",
      "10:00 a.m. - 1:30 p.m.",
      "Desfile de Bienvenida Candidatas",
      "El Cable - Av. Santander - Cra 22 hasta Cll 24",
      "desfile_via",
    ],
    [
      "2027-01-05",
      "10:00 a.m. - 1:30 p.m.",
      "Desfile de las Carretas del Roc\xEDo",
      "El Cable - Av. Santander - Cra 22 hasta Cll 24",
      "desfile_via",
    ],
    [
      "2027-01-07",
      "5:00 p.m. - 8:00 p.m.",
      "Desfile de las Naciones",
      "El Cable - Av. Santander - Cra 22 hasta Cll 24",
      "desfile_via",
    ],
    [
      "2027-01-08",
      "5:00 p.m. - 7:00 p.m.",
      "Desfile Solemne Nuestra Se\xF1ora de la Macarena",
      "Teatro Los Fundadores - Plaza de Toros Monumental",
      "desfile_via",
    ],
    [
      "2027-01-09",
      "9:00 a.m. - 12:00 m.",
      "Desfile de Carros Cl\xE1sicos y Antiguos",
      "Sector Mil\xE1n - Av. Santander - Cra 22 - Sector Chipre",
      "desfile_via",
    ],
  ];
  desfiles.forEach(([fecha, horario, nombre, escenario, perfil]) => {
    addMaster({
      tipo: "unico",
      startDate: fecha,
      horario,
      nombre,
      escenario,
      perfil,
    });
  });
  addMaster({
    tipo: "unico",
    startDate: "2027-01-04",
    horario: "5:00 p.m. - 7:00 p.m.",
    nombre: "Concierto Homenaje Julio Jaramillo con Choche Cja",
    escenario: "Auditorio Hernando Aristiz\xE1bal Botero - Confa",
    perfil: "cultural_teatro",
  });
  addMaster({
    tipo: "unico",
    startDate: "2027-01-06",
    horario: "5:00 p.m. - 7:00 p.m.",
    nombre: "Tuna de Zipaquir\xE1",
    escenario: "Auditorio Hernando Aristiz\xE1bal Botero - Confa",
    perfil: "cultural_teatro",
  });
  addMaster({
    tipo: "unico",
    startDate: "2027-01-08",
    horario: "5:00 p.m. - 7:00 p.m.",
    nombre: "Concierto a Grito Herido (Jenny Ram\xEDrez y Mariana Cristancho)",
    escenario: "Auditorio Hernando Aristiz\xE1bal Botero - Confa",
    perfil: "cultural_teatro",
  });
  addMaster({
    tipo: "unico",
    startDate: "2027-01-03",
    horario: "7:00 a.m. - 12:00 m.",
    nombre: "Ciclopaseo Feria de Manizales 2027",
    escenario:
      "Plaza de Bol\xEDvar - V\xEDa La Caba\xF1a - Quiebra de V\xE9lez - Cuchilla del Salado",
    perfil: "desfile_via",
  });
  addMaster({
    tipo: "unico",
    startDate: "2027-01-06",
    horario: "7:00 a.m. - 12:00 m.",
    nombre: "Circuito Cicl\xEDstico Feria de Manizales",
    escenario: "Plaza 51 - U. Cat\xF3lica - Plaza 51",
    perfil: "desfile_via",
  });
  addMaster({
    tipo: "unico",
    startDate: "2027-01-10",
    horario: "8:00 a.m. - 4:00 p.m.",
    nombre: "Encuentro Multi Grupos de Senderismo",
    escenario: "Bosque Popular El Prado",
    perfil: "deportivo",
  });
  addMaster({
    tipo: "unico",
    startDate: "2027-01-10",
    horario: "8:00 a.m. - 5:00 p.m.",
    nombre: "V\xE1lida Regional de Patinaje",
    escenario: "Bosque Popular El Prado - Patin\xF3dromo",
    perfil: "deportivo",
  });
  return masters;
};
