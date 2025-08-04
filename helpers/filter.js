exports.sort = (sort) => {
    const arraySort = [];

    if (sort) {
        for (const element of sort) {
            const value = element.replace(/^\[|\]$/g, '').split(", ");
            arraySort.push(value);
        }
    }

    return arraySort;
};

exports.search = (search) => {
    const arraySearch = [];

    if (search) {
        for (const element of sort) {
            const value = element.replace(/^\[|\]$/g, '').split(", ");
            arraySearch.push(value);
        }
    }

    return arraySearch;
};

exports.groupBy = (objectArray, ...properties) => {
    return [...Object.values(objectArray.reduce((accumulator, object) => {
        const key = JSON.stringify(properties.map((x) => object[x] || null));
        if (!accumulator[key]) {
            accumulator[key] = [];
        }
        accumulator[key].push(object);
        return accumulator;
    }, {}))];
}

exports.sum = (array, key) => {
    return array.reduce((a, b) => a + (b[key] || 0), 0);
}