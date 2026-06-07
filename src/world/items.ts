export type ItemId = 'notebook' | 'paper_flower' | 'boat_ticket' | 'hairpin';

export interface ItemDef {
  id: ItemId;
  name: string;
  desc: string;
}

export const ITEMS: Record<ItemId, ItemDef> = {
  notebook:     { id: 'notebook',     name: '笔记本', desc: '随身带着的小本子。听到的关键信息会自动记下。点击查看。' },
  paper_flower: { id: 'paper_flower', name: '纸花',   desc: '灰白一朵，卖花婆递的。' },
  boat_ticket:  { id: 'boat_ticket',  name: '船票',   desc: '从石水缸底部捞出的旧船票，纸质湿冷，票上只写了一个"渡"字——渡河，渡人，渡自己。\n持有此票者可渡过忘川而不失记忆。' },
  hairpin:      { id: 'hairpin',      name: '发簪',   desc: '生锈的发簪，上面隐约可以看到"汐"这个字。' }
};
