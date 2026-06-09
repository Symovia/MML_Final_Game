export type LocationId =
  | 'main_road'
  | 'smuggler_path'
  | 'water_tank_path'
  | 'wilderness'
  | 'ancient_tree';

export interface ExitDef {
  to: LocationId;
  label: string;
  hiddenUntilFlag?: string;
  hideWhenFlag?: string;   // 命中该 flag 时反向隐藏（用于"事件后该路径不再可走"）
}

export interface LocationDef {
  id: LocationId;
  title: string;
  zone: string;
  ambient: string;          // 进入时贴出的较长场景描写（多行也行）
  observe: string[];        // "观察四周" 命中文案池，按次数渐次解锁
  exits: ExitDef[];
}

export const LOCATIONS: Record<LocationId, LocationDef> = {
  main_road: {
    id: 'main_road',
    title: '黄泉路·主道',
    zone: '主路',
    ambient:
`你站在一条没有尽头的灰土路上。雾贴着地面走，脚踝以下被吞了，看不见鞋。两侧偶有歪斜的枯树，树皮干裂得像旧报纸。
路面是干裂的黄土夹着青黑色的碎石，每一步落下都没有声音，仿佛这里把声音也吃掉了。
鬼魂三三两两从你身边走过，低头，脚步极慢，方向都朝着同一个深处。没人看你，也没人侧身让你。
不远不近的地方，似乎有个老人远远跟着你；更远些是一个坐在青石上的婆婆，一台阶上有人在画什么。`,
    observe: [
      '路边的第三棵枯树下半蹲着一个老人，藏蓝劳保服磨得发白。他望了你一眼，又把视线收回去，像怕认错。',
      '青石上坐着一位老婆婆，面前摆了一排灰白色的纸折花，整整齐齐。她见你看过去，轻轻抬了抬手。',
      '更远处的台阶上有人蹲着，用树枝在地上一笔一笔画"正"字。画了几笔，又忘了画到第几个，重新数。',
      '你听见两个低头走路的鬼魂在小声议论："深处还有一棵很大的槐树……没人敢靠近。"声音很轻，但你听清了。',
      '雾里偶尔会浮起一截红线、一只布鞋、一封折角的信，停一会儿，又被雾收回去。'
    ],
    exits: [
      { to: 'smuggler_path',    label: '岔道·磨光的石头',   hiddenUntilFlag: 'heard_about_smuggler' },
      { to: 'water_tank_path',  label: '岔道·灰白空地',     hiddenUntilFlag: 'heard_about_tank' },
      { to: 'wilderness',       label: '岔道·旷野深处',     hiddenUntilFlag: 'heard_about_wilderness' },
      { to: 'ancient_tree',     label: '古槐树',           hiddenUntilFlag: 'heard_about_tree', hideWhenFlag: 'wifeInParty' }
    ]
  },

  smuggler_path: {
    id: 'smuggler_path',
    title: '岔道·磨光的石头',
    zone: '岔道 A',
    ambient:
`一条只有一人宽的小道从主路斜斜地切出来，路口被两丛枯草遮着，不留心就会错过。
走进十几步，空气陡然变冷。雾在这里更稠，呈一种半凝固的灰白，像泡过水的旧棉絮。
道的尽头是一块磨得发亮的青石。石头边坐着一个瘦得只剩一把骨头的人，影子很长，长得不像他自己的。
他身旁地上放着一只粗陶碗，碗里盛着小半碗水，深得近乎黑。`,
    observe: [
      '碗里的水深得几乎吸光，水面纹丝不动，连他呼吸时也不动。',
      '他打量你，眼睛亮了一下，又黯下去，像是在估什么价。',
      '石头上有几道浅浅的指甲划痕，像有人坐着等过很久很久。',
      '他袖口缝着一颗扣子，缝得歪歪扭扭，针脚显然不是他自己的手艺。'
    ],
    exits: [{ to: 'main_road', label: '黄泉主道' }]
  },

  water_tank_path: {
    id: 'water_tank_path',
    title: '岔道·灰白空地',
    zone: '岔道 B',
    ambient:
`又一条岔道，没有路标，路的尽头突然开阔出一块灰白色的空地。
空地正中是一口半人高的青灰石缸，缸身布满裂纹，被青苔从底向上爬了一圈。地面有几道干涸的水痕，从缸边一直爬到草丛深处，像是有人曾被拖出去。
四周没有一只鬼魂。连主路上那种零散的脚步声都听不见，安静得不太对。
缸壁向阳的一面刻着一行字，刻得不深，但足够看清。`,
    observe: [
      '缸壁刻着字：「若你将被溺死在此，你觉得你会看到什么？」笔画粗硬，像被人用碎瓷片划出来的。',
      '缸里是一汪几乎不反光的黑水。你低头看，水面似乎被你看晃了一下，又静下去。',
      '草丛深处的水痕末端有一只半埋的破布鞋——男式，鞋底磨得快透了。',
      '你站近些，能闻到极淡的金属味，像很久前的血。',
      '风从空地外面吹过，但绕开了这里。雾一进入缸沿，就不再前进。'
    ],
    exits: [{ to: 'main_road', label: '黄泉主道' }]
  },

  wilderness: {
    id: 'wilderness',
    title: '岔道·旷野深处',
    zone: '岔道 C',
    ambient:
`你从主路最深处转了个方向，路就消失了。
脚下是冷硬的碎石和裸露的灰色地皮，没有树、没有草。天压得很低，颜色是濒临熄灭的灰。
风停了。一切静止。你能听见自己很轻很轻的呼吸。
远处——远到你不敢确定那是不是真的——有一个灰袍的身影，沉默地站着，像一根被雾遗忘的旗杆。`,
    observe: [
      '袍角偶尔摆动一下，像有风，但你身上一点风都没有。',
      '他一直没有看你。你不能确定他是不是知道你在。',
      '你越站越觉得他在等什么——不是等你。',
      '地上有几道极浅的脚印，绕着他走了一圈又一圈，像有人曾经反复想靠近又退回去。',
      '你忽然不记得自己是怎么走到这里的。'
    ],
    exits: [{ to: 'main_road', label: '黄泉主道' }]
  },

  ancient_tree: {
    id: 'ancient_tree',
    title: '古槐树',
    zone: '隐处',
    ambient:
`一棵巨大的古槐立在荒道尽头。树干粗得三个人合抱不过来，树皮皲裂如老人的手背。
树根虬结地从地里钻出来，在地表凹成一个能藏一个人的浅洞。洞口朝背阴一侧，被几枝低矮的枯草虚虚遮着。
空气里有极淡的琥珀色的光，看不清在哪儿，但能感觉到它在缓慢地一呼一吸。
四周很安静，连主路上低头走过的鬼魂都不会拐到这里来。`,
    observe: [
      '树根凹陷处有被坐压过的痕迹——压得很久了，连凹下去的形状都微微定型。',
      '树干离地约一尺高的地方，有一道极小的指甲划痕，像"沈"字的起笔，没有画完。',
      '草丛里有几片灰白的纸花残瓣，边角被雾打湿得发软，像是从主路那边一路飘过来的。',
      '你站得越久，越觉得身后有人在屏住呼吸——不敢用力呼，怕被听见。',
      '一阵极轻的、断断续续的笑声从树根缝隙里漏出来一点点，又像是哭。'
    ],
    exits: [
      { to: 'main_road',     label: '黄泉主道' }
    ]
  }
};

export const STARTING_LOCATION: LocationId = 'main_road';

const LOCATION_EN: Record<LocationId, { title: string; zone: string }> = {
  main_road: { title: 'Huangquan Road · Main Path', zone: 'Main Path' },
  smuggler_path: { title: 'Side Path · Polished Stones', zone: 'Side Path A' },
  water_tank_path: { title: 'Side Path · Pale Clearing', zone: 'Side Path B' },
  wilderness: { title: 'Side Path · Deep Wasteland', zone: 'Side Path C' },
  ancient_tree: { title: 'Ancient Locust Tree', zone: 'Hidden Place' }
};

const EXIT_LABEL_EN: Partial<Record<`${LocationId}:${LocationId}`, string>> = {
  'main_road:smuggler_path': 'Side Path · Polished Stones',
  'main_road:water_tank_path': 'Side Path · Pale Clearing',
  'main_road:wilderness': 'Side Path · Deep Wasteland',
  'main_road:ancient_tree': 'Ancient Locust Tree',
  'smuggler_path:main_road': 'Huangquan Main Path',
  'water_tank_path:main_road': 'Huangquan Main Path',
  'wilderness:main_road': 'Huangquan Main Path',
  'ancient_tree:main_road': 'Huangquan Main Path'
};

const LOCATION_TEXT_EN: Record<LocationId, { ambient: string; observe: string[] }> = {
  main_road: {
    ambient:
`You stand on a grey dirt road with no visible end. Fog crawls along the ground and swallows everything below your ankles; you cannot see your shoes. Crooked dead trees stand here and there on both sides, their bark cracked like old newspaper.
The road is dry yellow earth mixed with blue-black gravel. Each step lands without a sound, as if this place has eaten sound itself.
Ghosts pass you in twos and threes, heads lowered, moving very slowly toward the same depth ahead. No one looks at you. No one steps aside.
Not too near and not too far, an old man seems to be following you. Farther away, an old woman sits on a bluestone, and someone on the steps is drawing something.`,
    observe: [
      'Under the third dead tree by the road, an old man crouches in a faded blue work jacket. He glances at you once, then pulls his gaze back, as if afraid of recognizing the wrong person.',
      'An old woman sits on a bluestone with a neat row of ash-white paper flowers set before her. When she notices you looking, she lifts her hand slightly.',
      'Farther away, someone crouches on the steps, drawing the character "正" stroke by stroke with a twig. After a few strokes, she forgets the count and starts again.',
      'You hear two ghosts walking with lowered heads whispering: "Deeper in, there is a very large locust tree... no one dares go near it." Their voices are faint, but you hear them clearly.',
      'In the fog, a red thread, a cloth shoe, and a folded letter surface for a moment, then are taken back.'
    ]
  },
  smuggler_path: {
    ambient:
`A narrow path cuts away from the main road, barely wide enough for one person. Two clumps of dead grass hide its mouth; without care, you would miss it.
After a dozen steps, the air turns sharply cold. The fog is thinner here, a half-congealed grey-white, like old cotton soaked in water.
At the end of the path lies a polished bluestone. Beside it sits a person so thin he seems to be only bones. His shadow stretches long, too long to look like his own.
On the ground beside him is a rough clay bowl, holding half a bowl of water so dark it is nearly black.`,
    observe: [
      'The water in the bowl seems to swallow light. Its surface does not ripple, not even when he breathes.',
      'He measures you with his eyes. For an instant they brighten, then darken again, as if he is estimating a price.',
      'Several shallow nail marks score the stone, as if someone once sat here waiting for a very long time.',
      'A button is sewn onto his cuff, crooked and twisted. The stitchwork clearly does not belong to his own hand.'
    ]
  },
  water_tank_path: {
    ambient:
`Another side path, unmarked, opens suddenly into a pale grey clearing.
At the center stands a blue-grey stone jar, half a person high. Cracks cover its body, and moss climbs up from the base. Several dried water trails run from the jar into the deeper grass, as if someone was once dragged away.
There is not a single ghost here. Even the scattered footsteps from the main road cannot be heard; the quiet feels wrong.
On the sunward side of the jar, a line of words has been carved shallowly into the stone, but clearly enough to read.`,
    observe: [
      'The jar is carved with a question: "If you were to be drowned here, what do you think you would see?" The strokes are crude, as if scratched out with broken porcelain.',
      'Inside the jar is black water that almost does not reflect light. When you lower your head, the surface seems to shiver once, then stills again.',
      'At the end of the water trail in the grass lies a half-buried torn cloth shoe. It is a man’s shoe, worn nearly through at the sole.',
      'Standing closer, you catch a very faint metallic smell, like blood from long ago.',
      'Wind passes around the clearing, but not through it. Once the fog reaches the rim of the jar, it goes no farther.'
    ]
  },
  wilderness: {
    ambient:
`You turn away from the deepest part of the main road, and the road vanishes.
Underfoot are cold hard stones and exposed grey earth. There are no trees, no grass. The sky hangs low, the color of ash on the verge of going out.
The wind has stopped. Everything is still. You can hear your own breathing, very faintly.
Far away, so far you are not sure it is real, a grey-robed figure stands in silence, like a forgotten banner left in the fog.`,
    observe: [
      'The hem of the robe moves now and then, as if there is wind, but no wind touches you.',
      'The figure has not looked at you once. You cannot tell whether it knows you are here.',
      'The longer you stand here, the more you feel it is waiting for something, but not for you.',
      'Several faint footprints circle it again and again, as if someone once tried repeatedly to approach, then retreated.',
      'Suddenly you cannot remember how you arrived here.'
    ]
  },
  ancient_tree: {
    ambient:
`A huge ancient locust tree stands at the end of the abandoned path. Its trunk is so thick that three people could not encircle it. The bark is cracked like the back of an old hand.
Its roots twist out of the ground and buckle into a shallow hollow large enough to hide a person. The opening faces the shaded side, half-covered by a few low dead grasses.
There is an extremely faint amber light in the air. You cannot see where it comes from, but you can feel it slowly breathing.
Everything around is quiet. Even the bowed ghosts on the main road do not come here.`,
    observe: [
      'There is a pressed-down mark in the hollow between the roots, long used, its shape almost set into the ground.',
      'About a foot above the ground on the trunk is a tiny fingernail scratch, like the first stroke of the character "沈", never finished.',
      'A few scraps of ash-white paper flower petals lie in the grass, damp at the edges, as if blown here from the main road.',
      'The longer you stand here, the more you feel someone behind you holding their breath, afraid to breathe too hard and be heard.',
      'A very faint, broken laugh leaks from between the roots, or perhaps it is crying.'
    ]
  }
};

export function locationTitle(id: LocationId, locale: 'zh' | 'en', fallback: string = LOCATIONS[id].title): string {
  return locale === 'en' ? LOCATION_EN[id].title : fallback;
}

export function locationZone(id: LocationId, locale: 'zh' | 'en', fallback: string = LOCATIONS[id].zone): string {
  return locale === 'en' ? LOCATION_EN[id].zone : fallback;
}

export function exitLabel(from: LocationId, to: LocationId, locale: 'zh' | 'en', fallback: string): string {
  return locale === 'en' ? (EXIT_LABEL_EN[`${from}:${to}`] ?? fallback) : fallback;
}

export function locationAmbient(id: LocationId, locale: 'zh' | 'en', fallback: string = LOCATIONS[id].ambient): string {
  return locale === 'en' ? LOCATION_TEXT_EN[id].ambient : fallback;
}

export function locationObserve(id: LocationId, locale: 'zh' | 'en', fallback: string[] = LOCATIONS[id].observe): string[] {
  return locale === 'en' ? LOCATION_TEXT_EN[id].observe : fallback;
}
