/** Der gemeinsame Werkort einer Gruppe (#2577); die Regeln teilt er sich mit der gemeinsamen Stadt (`fabrik-gelaende/shared/site.ts`). */
import '../../lib/growStore';

export { SharedSite as GroupSite, loadShared, withFactory, type FactoryNews, type SiteCommand as GroupCommand } from '@brett-und-blatt/fabrik-gelaende/shared/site';
