import DataLoader from "dataloader"
import type { PrismaClient } from "../prisma.js"

export type TableObjectProperties = Record<string, string>

// One loader per request context, so a list of table objects loads its properties in one query.
const loaders = new WeakMap<object, DataLoader<bigint, TableObjectProperties>>()

export function tableObjectPropertiesLoader(context: {
	prisma: PrismaClient
}): DataLoader<bigint, TableObjectProperties> {
	let loader = loaders.get(context)

	if (loader == null) {
		loader = new DataLoader(
			ids => loadTableObjectProperties(context.prisma, ids),
			// Batching only: a request can change properties between two loads.
			{ cache: false }
		)
		loaders.set(context, loader)
	}

	return loader
}

async function loadTableObjectProperties(
	prisma: PrismaClient,
	tableObjectIds: readonly bigint[]
): Promise<TableObjectProperties[]> {
	const properties = await prisma.tableObjectProperty.findMany({
		where: { tableObjectId: { in: [...tableObjectIds] } },
		orderBy: { id: "asc" }
	})

	const result = new Map<bigint, TableObjectProperties>(
		tableObjectIds.map(id => [id, {}])
	)

	for (const property of properties) {
		result.get(property.tableObjectId)[property.name] = property.value
	}

	return tableObjectIds.map(id => result.get(id))
}
