import { DEFAULT_CONNECTION_CONFIG } from '../Defaults/index.js';
import { makeCommunitiesSocket } from './communities.js';
import { extendSocket } from '../Utils/synacwave.js';
// export the last socket layer
const makeWASocket = (config) => {
    const newConfig = {
        ...DEFAULT_CONNECTION_CONFIG,
        ...config
    };
    return extendSocket(makeCommunitiesSocket(newConfig), newConfig);
};
export default makeWASocket;
//# sourceMappingURL=index.js.map