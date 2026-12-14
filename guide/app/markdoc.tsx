import {
	type RenderableTreeNode,
	parse as markdocParse,
	transform as markdocTransform,
	Tag,
} from '@markdoc/markdoc';
import type { Menu } from '~/navigation';

function textParts(children: RenderableTreeNode[]) {
	return children
		.flatMap((child) => (child instanceof Tag ? child.children : [child]))
		.filter((child) => typeof child === 'string');
}

function generateID(
	children: RenderableTreeNode[],
	attributes: Record<string, any>,
) {
	if (attributes.id && typeof attributes.id === 'string') {
		return attributes.id;
	}

	return textParts(children)
		.join(' ')
		.replace(/[?]/g, '')
		.replace(/\s+/g, '-')
		.toLowerCase();
}

export function parse(markdown: string) {
	const content = markdown
		.replace(
			/<details>\n?\s*<summary>(.+?)<\/summary>(.*?)<\/details>/gs,
			'{% details summary="$1" %}$2{% /details %}',
		)
		.replace(/<!-- (\/?(aside|sandbox)( \w+=".+")*) -->/g, '{% $1 %}');
	const ast = markdocParse(content);
	const node = markdocTransform(ast, {
		nodes: {
			fence: {
				render: 'Fence',
				attributes: {
					language: { type: String },
				},
			},
			heading: {
				attributes: {
					id: { type: String, required: false },
					level: { type: Number },
				},
				transform(node, config) {
					const attributes = node.transformAttributes(config);
					const children = node.transformChildren(config);

					return new Tag(
						`Heading`,
						{
							...attributes,
							id:
								attributes.level === 2
									? generateID(children, attributes)
									: undefined,
						},
						children,
					);
				},
			},
			link: {
				render: 'Link',
				attributes: {
					href: { type: String },
					title: { type: String },
				},
			},
		},
		tags: {
			aside: {
				render: 'Aside',
				description: 'Side notes',
			},
			sandbox: {
				render: 'Sandbox',
				description: 'To display an embedded sandbox',
				attributes: {
					title: {
						type: String,
						description: 'Title of the sandbox',
					},
					src: {
						type: String,
						required: true,
						description: 'Path to the source of the sandbox',
					},
				},
			},
			details: {
				render: 'Details',
				description: 'Native Details tag',
				attributes: {
					summary: {
						type: String,
						description: 'Summary of the block',
					},
				},
			},
		},
	});

	return groupSections(node);
}

function groupSections(content: RenderableTreeNode) {
	const toc: Menu = { title: '', links: [] };
	if (!(content instanceof Tag)) return { content, toc };

	const children: RenderableTreeNode[] = [];
	let section: Tag | undefined;

	for (const child of content.children) {
		if (child instanceof Tag && child.name === 'Heading') {
			const title = textParts(child.children).join('');
			if (child.attributes.level === 1) {
				if (toc.title) {
					throw new Error('There are multiple h1 headings in the document');
				}
				toc.title = title;
			} else if (child.attributes.id) {
				const id = child.attributes.id;
				section = new Tag('section', { id });
				children.push(section);
				toc.links.push({ title, to: `#${id}` });
			}
		}
		(section?.children ?? children).push(child);
	}

	content.children = children;
	const intro = children.find(
		(child): child is Tag => child instanceof Tag && child.name === 'p',
	);
	const description = intro ? textParts(intro.children).join('') : undefined;
	return { content, toc, description };
}
