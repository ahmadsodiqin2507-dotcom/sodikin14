// js/nn.js

export class NeuralNetwork {
    constructor(inputSize, hiddenSize, outputSize) {
        this.inputSize = inputSize;
        this.hiddenSize = hiddenSize;
        this.outputSize = outputSize;

        // Initialize weights and biases
        this.weightsInputHidden = []; // Array of arrays: [inputSize][hiddenSize]
        this.biasesHidden = [];       // Array of hiddenSize

        this.weightsHiddenOutput = []; // Array of arrays: [hiddenSize][outputSize]
        this.biasesOutput = [];        // Array of outputSize

        this.randomize();
    }

    randomize() {
        // Randomize input to hidden weights
        for (let i = 0; i < this.inputSize; i++) {
            this.weightsInputHidden[i] = [];
            for (let j = 0; j < this.hiddenSize; j++) {
                // Xavier/Glorot initialization or standard normal distribution
                this.weightsInputHidden[i][j] = (Math.random() * 2 - 1);
            }
        }

        // Randomize hidden biases
        for (let i = 0; i < this.hiddenSize; i++) {
            this.biasesHidden[i] = (Math.random() * 2 - 1);
        }

        // Randomize hidden to output weights
        for (let i = 0; i < this.hiddenSize; i++) {
            this.weightsHiddenOutput[i] = [];
            for (let j = 0; j < this.outputSize; j++) {
                this.weightsHiddenOutput[i][j] = (Math.random() * 2 - 1);
            }
        }

        // Randomize output biases
        for (let i = 0; i < this.outputSize; i++) {
            this.biasesOutput[i] = (Math.random() * 2 - 1);
        }
    }

    // Sigmoid activation function
    static sigmoid(x) {
        return 1 / (1 + Math.exp(-x));
    }

    // Tanh activation function
    static tanh(x) {
        return Math.tanh(x);
    }

    predict(inputs, returnActivations = false) {
        // Feedforward calculation
        // Input -> Hidden
        const hiddenActivations = new Array(this.hiddenSize);
        for (let j = 0; j < this.hiddenSize; j++) {
            let sum = 0;
            for (let i = 0; i < this.inputSize; i++) {
                sum += inputs[i] * this.weightsInputHidden[i][j];
            }
            sum += this.biasesHidden[j];
            hiddenActivations[j] = NeuralNetwork.tanh(sum);
        }

        // Hidden -> Output
        const outputActivations = new Array(this.outputSize);
        for (let j = 0; j < this.outputSize; j++) {
            let sum = 0;
            for (let i = 0; i < this.hiddenSize; i++) {
                sum += hiddenActivations[i] * this.weightsHiddenOutput[i][j];
            }
            sum += this.biasesOutput[j];
            outputActivations[j] = NeuralNetwork.tanh(sum); // output values range from -1 to 1
        }

        if (returnActivations) {
            return {
                inputs: [...inputs],
                hidden: hiddenActivations,
                outputs: outputActivations
            };
        }

        return outputActivations;
    }

    clone() {
        const copy = new NeuralNetwork(this.inputSize, this.hiddenSize, this.outputSize);
        
        // Deep copy weights input-hidden
        for (let i = 0; i < this.inputSize; i++) {
            for (let j = 0; j < this.hiddenSize; j++) {
                copy.weightsInputHidden[i][j] = this.weightsInputHidden[i][j];
            }
        }

        // Deep copy biases hidden
        for (let i = 0; i < this.hiddenSize; i++) {
            copy.biasesHidden[i] = this.biasesHidden[i];
        }

        // Deep copy weights hidden-output
        for (let i = 0; i < this.hiddenSize; i++) {
            for (let j = 0; j < this.outputSize; j++) {
                copy.weightsHiddenOutput[i][j] = this.weightsHiddenOutput[i][j];
            }
        }

        // Deep copy biases output
        for (let i = 0; i < this.outputSize; i++) {
            copy.biasesOutput[i] = this.biasesOutput[i];
        }

        return copy;
    }

    mutate(rate, amount = 0.1) {
        // Helper to mutate a single value using gaussian noise or simple uniform mutation
        const mutateValue = (val) => {
            if (Math.random() < rate) {
                // Add a small random Gaussian-like value
                const noise = (Math.random() + Math.random() + Math.random() - 1.5) * 2 * amount;
                let newVal = val + noise;
                // Clamp values between -1 and 1
                return Math.max(-1, Math.min(1, newVal));
            }
            return val;
        };

        // Mutate weights input-hidden
        for (let i = 0; i < this.inputSize; i++) {
            for (let j = 0; j < this.hiddenSize; j++) {
                this.weightsInputHidden[i][j] = mutateValue(this.weightsInputHidden[i][j]);
            }
        }

        // Mutate hidden biases
        for (let i = 0; i < this.hiddenSize; i++) {
            this.biasesHidden[i] = mutateValue(this.biasesHidden[i]);
        }

        // Mutate weights hidden-output
        for (let i = 0; i < this.hiddenSize; i++) {
            for (let j = 0; j < this.outputSize; j++) {
                this.weightsHiddenOutput[i][j] = mutateValue(this.weightsHiddenOutput[i][j]);
            }
        }

        // Mutate output biases
        for (let i = 0; i < this.outputSize; i++) {
            this.biasesOutput[i] = mutateValue(this.biasesOutput[i]);
        }
    }

    // Perform crossover between parentA and parentB
    static crossover(parentA, parentB) {
        const child = new NeuralNetwork(parentA.inputSize, parentA.hiddenSize, parentA.outputSize);

        // Uniform or point crossover
        const rate = 0.5; // 50% chance of selecting parent A or B for each weight

        // Input to hidden crossover
        for (let i = 0; i < child.inputSize; i++) {
            for (let j = 0; j < child.hiddenSize; j++) {
                child.weightsInputHidden[i][j] = (Math.random() < rate) 
                    ? parentA.weightsInputHidden[i][j] 
                    : parentB.weightsInputHidden[i][j];
            }
        }

        // Hidden biases crossover
        for (let i = 0; i < child.hiddenSize; i++) {
            child.biasesHidden[i] = (Math.random() < rate)
                ? parentA.biasesHidden[i]
                : parentB.biasesHidden[i];
        }

        // Hidden to output weights crossover
        for (let i = 0; i < child.hiddenSize; i++) {
            for (let j = 0; j < child.outputSize; j++) {
                child.weightsHiddenOutput[i][j] = (Math.random() < rate)
                    ? parentA.weightsHiddenOutput[i][j]
                    : parentB.weightsHiddenOutput[i][j];
            }
        }

        // Output biases crossover
        for (let i = 0; i < child.outputSize; i++) {
            child.biasesOutput[i] = (Math.random() < rate)
                ? parentA.biasesOutput[i]
                : parentB.biasesOutput[i];
        }

        return child;
    }
}
