// js/ga.js
import { NeuralNetwork } from './nn.js';

export class GeneticAlgorithm {
    constructor(elitismRate = 0.1, mutationRate = 0.05, mutationAmount = 0.1) {
        this.elitismRate = elitismRate;
        this.mutationRate = mutationRate;
        this.mutationAmount = mutationAmount;
    }

    // Breed a new generation from the current population of agents
    evolve(currentAgents, AgentClass, creatorFunction) {
        const popSize = currentAgents.length;
        const nextGeneration = [];

        // 1. Sort agents by fitness descending
        const sortedAgents = [...currentAgents].sort((a, b) => b.fitness - a.fitness);

        const bestFitness = sortedAgents[0].fitness;
        const avgFitness = currentAgents.reduce((sum, agent) => sum + agent.fitness, 0) / popSize;
        const worstFitness = sortedAgents[sortedAgents.length - 1].fitness;

        // 2. Elitism: Keep the top best performers exactly as they are
        const eliteCount = Math.max(1, Math.floor(popSize * this.elitismRate));
        for (let i = 0; i < eliteCount; i++) {
            const eliteAgent = sortedAgents[i];
            const childBrain = eliteAgent.brain.clone();
            
            // Create new agent with the cloned elite brain
            const child = creatorFunction(childBrain);
            child.isElite = true; // Mark as elite for UI/visual visualization
            nextGeneration.push(child);
        }

        // 3. Selection, Crossover, and Mutation for the rest of the population
        while (nextGeneration.length < popSize) {
            // Select two parents
            const parentA = this.tournamentSelect(sortedAgents, 5);
            const parentB = this.tournamentSelect(sortedAgents, 5);

            // Crossover
            let childBrain = NeuralNetwork.crossover(parentA.brain, parentB.brain);

            // Mutate
            childBrain.mutate(this.mutationRate, this.mutationAmount);

            // Create new agent with mutated brain
            const child = creatorFunction(childBrain);
            nextGeneration.push(child);
        }

        return {
            nextGeneration,
            stats: {
                bestFitness,
                avgFitness,
                worstFitness,
                bestBrain: sortedAgents[0].brain.clone()
            }
        };
    }

    // Tournament Selection: randomly select K agents and return the one with the highest fitness
    tournamentSelect(agents, k = 5) {
        let best = null;
        for (let i = 0; i < k; i++) {
            const ind = Math.floor(Math.random() * agents.length);
            const agent = agents[ind];
            if (best === null || agent.fitness > best.fitness) {
                best = agent;
            }
        }
        return best;
    }

    // Alternate selection: Roulette Wheel (just in case, but Tournament is usually better)
    rouletteSelect(agents) {
        // Shift fitness values to be positive if needed (our fitness is already positive)
        let totalFitness = agents.reduce((sum, agent) => sum + Math.max(0.0001, agent.fitness), 0);
        let r = Math.random() * totalFitness;
        let runningSum = 0;
        for (let i = 0; i < agents.length; i++) {
            runningSum += Math.max(0.0001, agents[i].fitness);
            if (runningSum >= r) {
                return agents[i];
            }
        }
        return agents[agents.length - 1];
    }
}
