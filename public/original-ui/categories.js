window.ScenezyCategories={
  names(rows){return [...new Set((Array.isArray(rows)?rows:[]).map(row=>typeof row==='string'?row:row?.name).filter(name=>typeof name==='string'&&name.trim()&&name!=='All'))];},
  label(name){const labels={Garba:'Navratri',Music:'Live music',Parties:'Parties & DJ'};return Object.hasOwn(labels,name)?labels[name]:name;},
  apply(target,rows){const names=this.names(rows),icons={Garba:'sun',Holi:'sun',Music:'music',Comedy:'mic'};target.splice(0,target.length,['All','spark'],...names.map(name=>[name,Object.hasOwn(icons,name)?icons[name]:'spark']));}
};
