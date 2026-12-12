import inventory from './atelierInventory.json' with {type:'json'};

export const displayModels=inventory.filter(asset=>asset.category==='展品');
export const isDisplayModel=(id:unknown)=>displayModels.some(model=>model.id===id);
