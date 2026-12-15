// One set of matching rules for listings, featured events and city options.
window.SZDiscovery = {
  cityKey(value) {return String(value ?? '').normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('en-IN');},
  category(value) {
    const display = String(value || 'Other').trim();
    const aliases = new Map([['party','Parties'],['parties','Parties'],['parties & dj','Parties'],['navratri','Garba'],['garba','Garba'],['live music','Music'],['music','Music'],['comedy','Comedy'],['holi','Holi'],['new year','New Year']]);
    return aliases.get(this.cityKey(display)) || display;
  },
  matchesCity(eventCity, selectedCity) {
    const selected = this.cityKey(selectedCity);
    return !selected || selected === 'all cities' || selected === 'all' || this.cityKey(eventCity) === selected;
  },
  filter(events, {city='All cities',category='All',query='',maxPrice=Infinity,sort='default'} = {}) {
    const search = query.trim().toLocaleLowerCase('en-IN');
    const result = events.filter(event => event.available && this.matchesCity(event.city,city) &&
      (category === 'All' || event.category === category) &&
      `${event.name} ${event.venue} ${event.category}`.toLocaleLowerCase('en-IN').includes(search) && event.price <= maxPrice);
    if (sort === 'low') result.sort((a,b) => a.price-b.price);
    if (sort === 'high') result.sort((a,b) => b.price-a.price);
    return result;
  },
  cities() {
    return ['Ahmedabad'];
  }
};
