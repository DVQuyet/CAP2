// Cửa vào của đồ thị quan hệ: mọi nơi require file này. Phần cài đặt nằm trong engine/, chia theo trách nhiệm.
const { runWithViewer, currentTier } = require('./engine/viewerTier');
const { personName } = require('./engine/edgeLabels');
const { loadClanGraph, clearClanCache, bumpGraphVersion } = require('./engine/clanGraph');
const { findRelationship } = require('./engine/relationshipPaths');
const { findPeopleByKinship, findPeopleByKinshipTerm, resolveKinshipChain } = require('./engine/kinshipSearch');
const { getChildrenOf, getSpousesOf, getParentsOf, getParentWithSpouseFallback, getPerson } = require('./engine/closeRelatives');

module.exports = {
    runWithViewer,
    currentTier,
    findRelationship,
    findPeopleByKinship,
    findPeopleByKinshipTerm,
    resolveKinshipChain,
    getChildrenOf,
    getSpousesOf,
    getParentsOf,
    getParentWithSpouseFallback,
    getPerson,
    loadClanGraph,
    clearClanCache,
    bumpGraphVersion,
    personName,
};
