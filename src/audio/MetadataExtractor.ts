import * as mm from 'music-metadata-browser';

export class MetadataExtractor {
    static async extract(file: File) {
        try {
            // music-metadata-browser v8+ API
            const metadata = await mm.parseBlob(file);

            const { common, format } = metadata;

            const artist = common.artist || 'Unknown Artist';
            const title = common.title || file.name.replace(/\.[^/.]+$/, '');
            const album = common.album || '';

            let cover: string | undefined = undefined;
            if (common.picture && common.picture.length > 0) {
                const pic = common.picture[0];
                const blob = new Blob([pic.data], { type: pic.format });
                cover = URL.createObjectURL(blob);
            }

            return {
                metadata: {
                    artist,
                    title,
                    album,
                    cover
                },
                duration: format.duration || 0
            };
        } catch (error) {
            console.warn('Failed to parse metadata', error);
            return {
                metadata: {
                    artist: 'Unknown Artist',
                    title: file.name.replace(/\.[^/.]+$/, ''),
                },
                duration: 0
            };
        }
    }
}
