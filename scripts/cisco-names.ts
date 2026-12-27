/** Names of the files of Cisco that have a mistake or signs that a name may not have. */
export const CISCO_NAMES: Readonly<Record<string, string>> = {
  '100baset hub': '100BaseT hub',
  '10GE_FCoE': '10GE FCoE',
  '3174 (desktop)': '3174 desktop',
  '3x74 (floor)': '3x74 floor',
  '7500ars (7513)': '7500 ARS 7513',
  accesspoint: 'access point',
  'androgenous person': 'person at desk',
  'car (1)': 'car',
  ciscosecurity: 'Cisco security',
  ciscoworks: 'CiscoWorks',
  'class 4_5 switch': 'class 4 5 switch',
  'cs-mars': 'CS MARS',
  'csm-s': 'CSM S',
  csu_dsu: 'CSU DSU',
  fileserver: 'file server tower',
  'general applicance': 'general appliance',
  'h.323': 'H323',
  hootphone: 'hoot phone',
  'hp mini': 'HP mini',
  'ibm mini as400': 'IBM mini AS400',
  man_woman: 'man and woman',
  'mini vax': 'mini VAX',
  'mulitswitch device': 'multiswitch device',
  ons15500: 'ONS 15500',
  'page icon': 'page',
  phone_fax: 'phone fax',
  router_firewall: 'router firewall',
  'routerin building': 'router in building',
  rpsrps: 'RPS',
  'sattelite dish': 'satellite dish',
  sattelite: 'satellite',
  'simulitlayer switch': 'silicon multilayer switch',
  'sip proxy werver': 'SIP proxy server',
  'telecommuter icon': 'telecommuter',
  ubr910: 'uBR910',
  'voice commserver': 'voice communications server',
  'wi-fi tag': 'WiFi tag',
};

/** Words that go in capital letters in a title. */
export const CISCO_SHORT: ReadonlySet<string> = new Set(
  'ace acs adm ap asa asic asr ata atm avs axp bbfw bbsm bts ca cddi cdm cpe cte cube dpt dslam dsl dwdm fc fddi fwsm iad ibm icm ics ios ip iptc iptv iscsi isdn itp jbod lan mas mau mcu mdu me mgc mgx moh mse mux nac nce pad pbx pc pda pgw pix pmc pxf rf slb ssc ssl stb stp tdm tp tv umg upc ups vip vpn vsd vss wae wism wlan www'.split(' '),
);

/** The first that fits is the category. */
export const CISCO_GROUPS: readonly (readonly [RegExp, string])[] = [
  [/\b(?:man|woman|person|telecommuter|building|branch|business|university|house|car|truck)\b/i, 'People and places'],
  [/firewall|vpn|\bnac\b|\bacs\b|\basa\b|security|\block\b|\bkeys?\b|guard|detector|mars|csm-s|netranger|ssl|\bca\b|vault/i, 'Security'],
  [/wireless|access point|\bap\b|wlan|wism|wifi|antenna|radio|satellite|mobile|\bmse\b|ground terminal/i, 'Wireless'],
  [/phone|voice|call|unity|unified|video|iptv|\btv\b|pbx|contact center|meetingplace|softswitch|communicator|\bmcu\b|h323|gatekeeper|\bsip\b|\bmoh\b|\bupc\b|streamer|microphone|speaker|turret|octel|fax|set top|\bstb\b/i, 'Voice and video'],
  [/router|\basr\b|10700|7500|carrier routing/i, 'Routers'],
  [/storage|fibre channel|jbod|tape|nexus|director-class|fcoe|disk|database|cabinet|\bvss\b/i, 'Data center and storage'],
  [/switch|hub|bridge|repeater|6700/i, 'Switches'],
  [/server|host|mainframe|supercomputer|\bpc\b|laptop|workstation|terminal|macintosh|printer|scanner|tablet|\bpda\b|handheld|\bmini\b|tower|browser|web cluster|\bpad$/i, 'Computers'],
  [/optical|\bons|15200|metro|dwdm|\badm\b|\bmux\b|dslam|modem|dsl|cable|\bfddi\b|token|\bdpt\b/i, 'Transport'],
];
